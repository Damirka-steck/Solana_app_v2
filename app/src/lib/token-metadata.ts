import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { walletAdapterIdentity } from "@metaplex-foundation/umi-signer-wallet-adapters";
import { createV1, mplTokenMetadata, TokenStandard } from "@metaplex-foundation/mpl-token-metadata";
import { publicKey as umiPublicKey, percentAmount } from "@metaplex-foundation/umi";
import { WalletContextState } from "@solana/wallet-adapter-react";
import { RPC_ENDPOINT } from "./constants";

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function createTokenMetadata(
  wallet: WalletContextState,
  mintAddress: string,
  name: string,
  symbol: string,
  description: string,
  imageUrl?: string,
) {
  if (!wallet.publicKey) throw new Error("Wallet not connected");

  const umi = createUmi(RPC_ENDPOINT)
    .use(walletAdapterIdentity(wallet))
    .use(mplTokenMetadata());

  const metadataJson = {
    name,
    symbol,
    description,
    image: imageUrl || "",
    attributes: [
      { trait_type: "Platform", value: "RealYield" },
      { trait_type: "Type", value: "RWA Token" },
    ],
  };

  const metadataUri = "data:application/json;base64," + utf8ToBase64(JSON.stringify(metadataJson));

  try {
    await createV1(umi, {
      mint: umiPublicKey(mintAddress),
      name: name.slice(0, 32),
      symbol: symbol.slice(0, 10),
      uri: metadataUri,
      sellerFeeBasisPoints: percentAmount(0),
      tokenStandard: TokenStandard.Fungible,
    }).sendAndConfirm(umi);

    return true;
  } catch (e: any) {
    console.error("Metadata error:", e);
    if (e.message?.includes("already in use")) return true;
    throw e;
  }
}
