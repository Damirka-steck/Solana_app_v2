export async function uploadToIPFS(file: File): Promise<{ cid: string; url: string; hash: string }> {
  // SHA-256 hash in browser
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hash = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");

  // Upload through server proxy (API key hidden on backend)
  const formData = new FormData();
  formData.append("file", file);

  const res = await fetch("/api/ipfs", {
    method: "POST",
    body: formData,
  });

  if (!res.ok) throw new Error("IPFS upload failed: " + await res.text());

  const data = await res.json();
  return {
    cid: data.cid,
    url: "https://gateway.pinata.cloud/ipfs/" + data.cid,
    hash,
  };
}

export function getIPFSUrl(cid: string): string {
  if (!cid) return "";
  return "https://gateway.pinata.cloud/ipfs/" + cid;
}
