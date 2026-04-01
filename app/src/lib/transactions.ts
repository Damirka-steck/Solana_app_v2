import { Connection, PublicKey, ParsedTransactionWithMeta, ConfirmedSignatureInfo } from "@solana/web3.js";
import { PROGRAM_ID } from "./constants";

export interface AssetTransaction {
  signature: string;
  blockTime: number;
  type: "create" | "buy" | "yield_deposit" | "yield_claim" | "sell_order" | "execute_order" | "verify" | "unknown";
  description: string;
  amount?: number; // lamports
  from?: string;
  to?: string;
  success: boolean;
}

// Instruction discriminators from Anchor (first 8 bytes of SHA256 of instruction name)
const IX_MAP: Record<string, AssetTransaction["type"]> = {
  "init_asset": "create",
  "init_asset_mint": "create",
  "buy_shares": "buy",
  "deposit_yield": "yield_deposit",
  "claim_yield": "yield_claim",
  "create_sell_order": "sell_order",
  "execute_order": "execute_order",
  "verify_asset": "verify",
};

function parseInstructionType(logs: string[]): AssetTransaction["type"] {
  for (const log of logs) {
    if (log.includes("Instruction: InitAsset")) return "create";
    if (log.includes("Instruction: InitAssetMint")) return "create";
    if (log.includes("Instruction: BuyShares")) return "buy";
    if (log.includes("Instruction: DepositYield")) return "yield_deposit";
    if (log.includes("Instruction: ClaimYield")) return "yield_claim";
    if (log.includes("Instruction: CreateSellOrder")) return "sell_order";
    if (log.includes("Instruction: ExecuteOrder")) return "execute_order";
    if (log.includes("Instruction: VerifyAsset")) return "verify";
  }
  return "unknown";
}

function getDescription(type: AssetTransaction["type"]): string {
  switch (type) {
    case "create": return "Создание актива";
    case "buy": return "Покупка долей";
    case "yield_deposit": return "Внесение дохода";
    case "yield_claim": return "Получение дохода";
    case "sell_order": return "Ордер на продажу";
    case "execute_order": return "Покупка на P2P";
    case "verify": return "Верификация актива";
    default: return "Транзакция";
  }
}

function getTypeColor(type: AssetTransaction["type"]): string {
  switch (type) {
    case "create": return "violet";
    case "buy": return "blue";
    case "yield_deposit": return "amber";
    case "yield_claim": return "emerald";
    case "sell_order": return "orange";
    case "execute_order": return "cyan";
    case "verify": return "indigo";
    default: return "zinc";
  }
}

export { getTypeColor };

export async function fetchAssetTransactions(
  connection: Connection,
  assetPubkey: PublicKey,
  limit: number = 20
): Promise<AssetTransaction[]> {
  try {
    // Get signatures for the asset account
    const signatures: ConfirmedSignatureInfo[] = await connection.getSignaturesForAddress(
      assetPubkey,
      { limit }
    );

    const transactions: AssetTransaction[] = [];

    for (const sig of signatures) {
      try {
        const tx = await connection.getParsedTransaction(sig.signature, {
          maxSupportedTransactionVersion: 0,
        });

        if (!tx || !tx.meta) continue;

        const logs = tx.meta.logMessages || [];

        // Only include our program's transactions
        const isOurProgram = logs.some(l => l.includes(PROGRAM_ID.toString()));
        if (!isOurProgram) continue;

        const type = parseInstructionType(logs);
        const preBalances = tx.meta.preBalances || [];
        const postBalances = tx.meta.postBalances || [];

        // Calculate SOL movement (approximate)
        let amount: number | undefined;
        if (preBalances.length > 0 && postBalances.length > 0) {
          const diff = Math.abs(preBalances[0] - postBalances[0]);
          if (diff > 5000) amount = diff; // Ignore tiny fee-only changes
        }

        const accounts = tx.transaction.message.accountKeys;
        const from = accounts[0]?.pubkey?.toString();

        transactions.push({
          signature: sig.signature,
          blockTime: sig.blockTime || 0,
          type,
          description: getDescription(type),
          amount,
          from,
          success: !sig.err,
        });
      } catch {
        // Skip failed parse
      }
    }

    return transactions;
  } catch (e) {
    console.error("Fetch transactions error:", e);
    return [];
  }
}

export async function fetchWalletTransactions(
  connection: Connection,
  walletPubkey: PublicKey,
  limit: number = 30
): Promise<AssetTransaction[]> {
  try {
    const signatures = await connection.getSignaturesForAddress(walletPubkey, { limit });
    const transactions: AssetTransaction[] = [];

    for (const sig of signatures) {
      try {
        const tx = await connection.getParsedTransaction(sig.signature, { maxSupportedTransactionVersion: 0 });
        if (!tx || !tx.meta) continue;
        const logs = tx.meta.logMessages || [];
        const isOurProgram = logs.some(l => l.includes(PROGRAM_ID.toString()));
        if (!isOurProgram) continue;

        const type = parseInstructionType(logs);
        const preBalances = tx.meta.preBalances || [];
        const postBalances = tx.meta.postBalances || [];
        let amount: number | undefined;
        if (preBalances.length > 0 && postBalances.length > 0) {
          const diff = Math.abs(preBalances[0] - postBalances[0]);
          if (diff > 5000) amount = diff;
        }

        transactions.push({
          signature: sig.signature,
          blockTime: sig.blockTime || 0,
          type,
          description: getDescription(type),
          amount,
          from: tx.transaction.message.accountKeys[0]?.pubkey?.toString(),
          success: !sig.err,
        });
      } catch {}
    }
    return transactions;
  } catch (e) {
    console.error("Wallet tx error:", e);
    return [];
  }
}
