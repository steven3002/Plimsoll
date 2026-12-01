// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {PQApproval} from "bowline/contracts/approval/PQApproval.sol";
import {PQText} from "bowline/contracts/approval/PQText.sol";

interface IBalanceOf {
    function balanceOf(address account) external view returns (uint256);
}

/// @title Plimsoll
/// @notice Proof of reserves on QoreChain: reserve accounts prove ownership with ML-DSA-87, a pinned auditor
/// signs each epoch's Merkle-sum root and liabilities, reserves are read on chain, and customers can dispute.
contract Plimsoll {
    string public constant APP = "plimsoll-v1";
    string public constant EVM_CHAIN_ID = "9800";
    string public constant COSMOS_CHAIN_ID = "qorechain-diana";
    uint256 public constant MAX_RESERVES = 20;
    uint256 private constant BPS = 10_000;
    uint256 private constant WEI_PER_UQOR = 1e12;

    struct Epoch {
        bytes32 root;
        uint256 liabQor;
        uint256 liabFusd;
        uint256 resQor;
        uint256 resFusd;
        uint256 ratioQorBps;
        uint256 ratioFusdBps;
        uint256 pqShareQorBps;
        uint256 pqShareFusdBps;
        bool solvent;
        uint64 publishedAt;
    }

    address public immutable admin;
    address public immutable auditor;
    bytes32 public immutable auditorKeyHash;
    address public immutable publisher;
    address public immutable fusd;
    string public exchangeId;

    address[] private _reserves;
    mapping(address => bool) public isReserve;
    mapping(uint256 => Epoch) public epochs;
    uint256 public epochCount;
    mapping(uint256 => mapping(address => bool)) public disputed;
    mapping(uint256 => uint256) public disputeCount;
    mapping(address => mapping(uint256 => bool)) public usedNonce;

    event ReserveAdded(address indexed reserve, bytes32 keyHash);
    event EpochPublished(uint256 indexed epoch, bytes32 root, bool solvent, uint256 ratioQorBps, uint256 ratioFusdBps);
    event Disputed(uint256 indexed epoch, address indexed account, bytes32 leafHash);

    error NotAdmin();
    error NotPublisher();
    error TooManyReserves();
    error AlreadyReserve(address reserve);
    error WrongEpoch(uint256 expected, uint256 given);
    error UnknownEpoch(uint256 epoch);
    error NonceUsed(address signer, uint256 nonce);
    error AlreadyDisputed(uint256 epoch);
    error WrongAuditorKey();
    error BadExchangeId();
    error ZeroAddress();
    error RolesNotSeparate();
    error FusdNotContract();
    error Expired(uint256 expiresAt);

    constructor(string memory exchangeId_, address auditor_, address publisher_, address fusd_) {
        if (auditor_ == address(0) || publisher_ == address(0) || fusd_ == address(0)) revert ZeroAddress();
        if (auditor_ == publisher_ || auditor_ == msg.sender) revert RolesNotSeparate();
        if (fusd_.code.length == 0) revert FusdNotContract();
        _checkExchangeId(bytes(exchangeId_));
        (bool registered, uint8 algorithmId, bool proven, bytes32 keyHash) = _keyStatus(auditor_);
        if (!registered) revert PQApproval.KeyNotRegistered();
        if (algorithmId != PQApproval.ALGORITHM_ML_DSA_87) revert PQApproval.UnsupportedAlgorithm(algorithmId);
        if (!proven) revert PQApproval.PossessionNotProven();
        admin = msg.sender;
        auditor = auditor_;
        auditorKeyHash = keyHash;
        publisher = publisher_;
        fusd = fusd_;
        exchangeId = exchangeId_;
    }

    /// @notice Registers `reserve` with its own ML-DSA-87 approval of the reserve text, valid until `expiresAt`.
    function addReserve(address reserve, uint256 expiresAt, uint256 nonce, bytes calldata sig) external {
        if (msg.sender != admin) revert NotAdmin();
        if (block.timestamp > expiresAt) revert Expired(expiresAt);
        if (_reserves.length >= MAX_RESERVES) revert TooManyReserves();
        if (isReserve[reserve]) revert AlreadyReserve(reserve);
        _useNonce(reserve, nonce);
        bytes32 keyHash = PQApproval.verify(reserve, COSMOS_CHAIN_ID, bytes(reserveText(reserve, expiresAt, nonce)), sig);
        isReserve[reserve] = true;
        _reserves.push(reserve);
        emit ReserveAdded(reserve, keyHash);
    }

    /// @notice Publishes the next epoch signed by the pinned auditor, no later than `expiresAt`, and records the
    /// reserves read on chain at that moment.
    function publishEpoch(
        uint256 epoch,
        bytes32 root,
        uint256 liabQor,
        uint256 liabFusd,
        uint256 expiresAt,
        uint256 nonce,
        bytes calldata sig
    ) external {
        if (msg.sender != publisher) revert NotPublisher();
        if (epoch != epochCount + 1) revert WrongEpoch(epochCount + 1, epoch);
        if (block.timestamp > expiresAt) revert Expired(expiresAt);
        _useNonce(auditor, nonce);
        bytes memory text = bytes(epochText(epoch, root, liabQor, liabFusd, expiresAt, nonce));
        if (PQApproval.verify(auditor, COSMOS_CHAIN_ID, text, sig) != auditorKeyHash) revert WrongAuditorKey();

        Epoch memory e = _measure();
        e.root = root;
        e.liabQor = liabQor;
        e.liabFusd = liabFusd;
        e.ratioQorBps = _ratio(e.resQor, liabQor);
        e.ratioFusdBps = _ratio(e.resFusd, liabFusd);
        e.solvent = e.resQor >= liabQor && e.resFusd >= liabFusd;
        e.publishedAt = uint64(block.timestamp);
        epochs[epoch] = e;
        epochCount = epoch;
        emit EpochPublished(epoch, root, e.solvent, e.ratioQorBps, e.ratioFusdBps);
    }

    /// @notice Records the caller's signed dispute of their entry in `epoch`; one per account per epoch.
    function fileDispute(uint256 epoch, bytes32 leafHash, uint256 nonce, bytes calldata sig) external {
        if (epoch == 0 || epoch > epochCount) revert UnknownEpoch(epoch);
        if (disputed[epoch][msg.sender]) revert AlreadyDisputed(epoch);
        _useNonce(msg.sender, nonce);
        PQApproval.verify(msg.sender, COSMOS_CHAIN_ID, bytes(disputeText(msg.sender, epoch, leafHash, nonce)), sig);
        disputed[epoch][msg.sender] = true;
        disputeCount[epoch] += 1;
        emit Disputed(epoch, msg.sender, leafHash);
    }

    function reserves() external view returns (address[] memory) {
        return _reserves;
    }

    /// @notice `plimsoll-v1|reserve|9800|<contract>|<reserve>|<exchangeId>|<expiresAt>|<nonce>`
    function reserveText(address reserve, uint256 expiresAt, uint256 nonce) public view returns (string memory) {
        string[] memory parts = _head("reserve", 8);
        parts[4] = PQText.hexAddress(reserve);
        parts[5] = exchangeId;
        parts[6] = PQText.decimal(expiresAt);
        parts[7] = PQText.decimal(nonce);
        return PQText.join(parts);
    }

    /// @notice `plimsoll-v1|epoch|9800|<contract>|<auditor>|<epoch>|<root>|<liabilitiesHash>|<expiresAt>|<nonce>`
    function epochText(
        uint256 epoch,
        bytes32 root,
        uint256 liabQor,
        uint256 liabFusd,
        uint256 expiresAt,
        uint256 nonce
    ) public view returns (string memory) {
        string[] memory parts = _head("epoch", 10);
        parts[4] = PQText.hexAddress(auditor);
        parts[5] = PQText.decimal(epoch);
        parts[6] = PQText.hex32(root);
        parts[7] = PQText.hex32(liabilitiesHash(liabQor, liabFusd));
        parts[8] = PQText.decimal(expiresAt);
        parts[9] = PQText.decimal(nonce);
        return PQText.join(parts);
    }

    /// @notice `plimsoll-v1|dispute|9800|<contract>|<account>|<epoch>|<leafHash>|<nonce>`
    function disputeText(address account, uint256 epoch, bytes32 leafHash, uint256 nonce)
        public
        view
        returns (string memory)
    {
        string[] memory parts = _head("dispute", 8);
        parts[4] = PQText.hexAddress(account);
        parts[5] = PQText.decimal(epoch);
        parts[6] = PQText.hex32(leafHash);
        parts[7] = PQText.decimal(nonce);
        return PQText.join(parts);
    }

    function liabilitiesHash(uint256 liabQor, uint256 liabFusd) public pure returns (bytes32) {
        return keccak256(abi.encode(liabQor, liabFusd));
    }

    function _head(string memory action, uint256 length) private view returns (string[] memory parts) {
        parts = new string[](length);
        parts[0] = APP;
        parts[1] = action;
        parts[2] = EVM_CHAIN_ID;
        parts[3] = PQText.hexAddress(address(this));
    }

    /// @dev Sums each reserve's QOR (18-decimal EVM view, reported in uqor) and fUSD, and the part held by
    /// reserves whose ML-DSA-87 key is registered and possession-proven right now.
    function _measure() private view returns (Epoch memory e) {
        uint256 qorWei;
        uint256 pqQorWei;
        uint256 pqFusd;
        uint256 count = _reserves.length;
        for (uint256 i = 0; i < count; ++i) {
            address r = _reserves[i];
            uint256 q = r.balance;
            uint256 f = IBalanceOf(fusd).balanceOf(r);
            qorWei += q;
            e.resFusd += f;
            (bool registered, uint8 algorithmId, bool proven,) = _keyStatus(r);
            if (registered && proven && algorithmId == PQApproval.ALGORITHM_ML_DSA_87) {
                pqQorWei += q;
                pqFusd += f;
            }
        }
        e.resQor = qorWei / WEI_PER_UQOR;
        e.pqShareQorBps = qorWei == 0 ? 0 : (pqQorWei * BPS) / qorWei;
        e.pqShareFusdBps = e.resFusd == 0 ? 0 : (pqFusd * BPS) / e.resFusd;
    }

    function _ratio(uint256 reservesAmount, uint256 liabilities) private pure returns (uint256) {
        return liabilities == 0 ? BPS : (reservesAmount * BPS) / liabilities;
    }

    function _useNonce(address signer, uint256 nonce) private {
        if (usedNonce[signer][nonce]) revert NonceUsed(signer, nonce);
        usedNonce[signer][nonce] = true;
    }

    /// @dev Reads `pqcKeyStatus(account)` and fails closed when the precompile reverts or is inactive.
    function _keyStatus(address account)
        private
        view
        returns (bool registered, uint8 algorithmId, bool proven, bytes32 keyHash)
    {
        (bool ok, bytes memory data) = PQApproval.PQC_KEY_STATUS.staticcall(
            abi.encodeWithSignature("pqcKeyStatus(address)", account)
        );
        if (!ok) revert PQApproval.PrecompileCallFailed(PQApproval.PQC_KEY_STATUS);
        if (data.length == 0) revert PQApproval.PrecompileInactive(PQApproval.PQC_KEY_STATUS);
        bytes memory pubkey;
        (registered, algorithmId, pubkey, proven) = abi.decode(data, (bool, uint8, bytes, bool));
        keyHash = keccak256(pubkey);
    }

    function _checkExchangeId(bytes memory id) private pure {
        if (id.length == 0 || id.length > 32) revert BadExchangeId();
        for (uint256 i = 0; i < id.length; ++i) {
            if (id[i] == "|") revert BadExchangeId();
        }
    }
}
