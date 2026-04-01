import { NextRequest, NextResponse } from "next/server";

const EGOV_API_KEY = "6c18ff3bd6a24509bbcc236d64d7d5b7";
const EGOV_BASE = "https://data.egov.kz/api/v4";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const cadastral = searchParams.get("cadastral");
  const address = searchParams.get("address");

  if (!cadastral && !address) {
    return NextResponse.json({ error: "Укажите cadastral или address" }, { status: 400 });
  }

  try {
    let query;
    if (cadastral) {
      query = JSON.stringify({
        size: 10,
        query: { bool: { must: [{ match: { cadastre_number: cadastral } }] } }
      });
    } else {
      query = JSON.stringify({
        size: 10,
        query: { bool: { must: [{ match: { full_path_rus: address } }] } }
      });
    }

    const url = EGOV_BASE + "/s_grounds_new?apiKey=" + EGOV_API_KEY + "&source=" + encodeURIComponent(query);
    const res = await fetch(url);

    if (!res.ok) {
      return NextResponse.json({ error: "eGov API error: " + res.status }, { status: 502 });
    }

    const data = await res.json();
    return NextResponse.json(data);
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "eGov request failed" }, { status: 500 });
  }
}
