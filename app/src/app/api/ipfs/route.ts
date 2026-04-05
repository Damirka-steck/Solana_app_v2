import { NextRequest, NextResponse } from "next/server";

const PINATA_JWT = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySW5mb3JtYXRpb24iOnsiaWQiOiJkZDQwOTY1Mi1lOTI0LTRjZGMtYTdjMC00ZGU3Y2YxYzRhZDgiLCJlbWFpbCI6ImZhc3QuZ2VwYXJkLjA4LjA3QGdtYWlsLmNvbSIsImVtYWlsX3ZlcmlmaWVkIjp0cnVlLCJwaW5fcG9saWN5Ijp7InJlZ2lvbnMiOlt7ImRlc2lyZWRSZXBsaWNhdGlvbkNvdW50IjoxLCJpZCI6IkZSQTEifSx7ImRlc2lyZWRSZXBsaWNhdGlvbkNvdW50IjoxLCJpZCI6Ik5ZQzEifV0sInZlcnNpb24iOjF9LCJtZmFfZW5hYmxlZCI6ZmFsc2UsInN0YXR1cyI6IkFDVElWRSJ9LCJhdXRoZW50aWNhdGlvblR5cGUiOiJzY29wZWRLZXkiLCJzY29wZWRLZXlLZXkiOiIxOWVhM2UwZTMwM2VkMTljYmQ2YyIsInNjb3BlZEtleVNlY3JldCI6IjdlZTViNGQ2NTE2MWI2ZDZjYTIzYmZhY2JlZTBiMDBkZGFlNTAyZTVkZmEyZTAwNzhhYjRlMzA2NWU1YmQ5OTkiLCJleHAiOjE4MDYyMTQ1OTN9.z_0t2GNThzgO-yqzL-EZ977xA6cPwHjPndQcepLquJM";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const pinataForm = new FormData();
    pinataForm.append("file", file);
    pinataForm.append("pinataMetadata", JSON.stringify({ name: file.name }));

    const res = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
      method: "POST",
      headers: { Authorization: "Bearer " + PINATA_JWT },
      body: pinataForm,
    });

    if (!res.ok) {
      const err = await res.text();
      return NextResponse.json({ error: "Pinata error: " + err }, { status: 502 });
    }

    const data = await res.json();
    return NextResponse.json({ cid: data.IpfsHash });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Upload failed" }, { status: 500 });
  }
}
