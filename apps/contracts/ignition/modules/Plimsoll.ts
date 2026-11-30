import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * Deploys Plimsoll. Defaults are the public testnet demo accounts: the auditor (a script account standing in for
 * the auditor's QoreX account), the publisher bot and the fUSD token. The auditor needs a registered,
 * possession-proven ML-DSA-87 key before the deploy, since the constructor pins it.
 */
export default buildModule("PlimsollModule", (m) => {
  const exchangeId = m.getParameter("exchangeId", "demo-exchange");
  const auditor = m.getParameter("auditor", "0xd22b2CCcbed549Ac949825FF9E23b4F988563AD6");
  const publisher = m.getParameter("publisher", "0xa3C0746630Bd2F3DdB5c09B8Ed0f9104e8151438");
  const fusd = m.getParameter("fusd", "0x97143B771D34ddb9130b807b135Ae675A5a963CA");
  const plimsoll = m.contract("Plimsoll", [exchangeId, auditor, publisher, fusd]);
  return { plimsoll };
});
