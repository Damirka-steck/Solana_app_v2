const PINATA_JWT = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySW5mb3JtYXRpb24iOnsiaWQiOiJkZDQwOTY1Mi1lOTI0LTRjZGMtYTdjMC00ZGU3Y2YxYzRhZDgiLCJlbWFpbCI6ImZhc3QuZ2VwYXJkLjA4LjA3QGdtYWlsLmNvbSIsImVtYWlsX3ZlcmlmaWVkIjp0cnVlLCJwaW5fcG9saWN5Ijp7InJlZ2lvbnMiOlt7ImRlc2lyZWRSZXBsaWNhdGlvbkNvdW50IjoxLCJpZCI6IkZSQTEifSx7ImRlc2lyZWRSZXBsaWNhdGlvbkNvdW50IjoxLCJpZCI6Ik5ZQzEifV0sInZlcnNpb24iOjF9LCJtZmFfZW5hYmxlZCI6ZmFsc2UsInN0YXR1cyI6IkFDVElWRSJ9LCJhdXRoZW50aWNhdGlvblR5cGUiOiJzY29wZWRLZXkiLCJzY29wZWRLZXlLZXkiOiIxOWVhM2UwZTMwM2VkMTljYmQ2YyIsInNjb3BlZEtleVNlY3JldCI6IjdlZTViNGQ2NTE2MWI2ZDZjYTIzYmZhY2JlZTBiMDBkZGFlNTAyZTVkZmEyZTAwNzhhYjRlMzA2NWU1YmQ5OTkiLCJleHAiOjE4MDYyMTQ1OTN9.z_0t2GNThzgO-yqzL-EZ977xA6cPwHjPndQcepLquJM";

export async function uploadToIPFS(file: File): Promise<{ cid: string; url: string; hash: string }> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hash = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");

  const formData = new FormData();
  formData.append("file", file);
  formData.append("pinataMetadata", JSON.stringify({ name: file.name }));

  const res = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
    method: "POST",
    headers: { Authorization: "Bearer " + PINATA_JWT },
    body: formData,
  });

  if (!res.ok) throw new Error("IPFS upload failed: " + await res.text());

  const data = await res.json();
  return { cid: data.IpfsHash, url: "https://gateway.pinata.cloud/ipfs/" + data.IpfsHash, hash };
}

export function getIPFSUrl(cid: string): string {
  if (!cid) return "";
  return "https://gateway.pinata.cloud/ipfs/" + cid;
}
