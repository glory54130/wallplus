import { NextResponse } from "next/server";
import os from "node:os";

export async function GET() {
  const nets = os.networkInterfaces();
  let lanIp: string | null = null;

  for (const name of Object.keys(nets)) {
    const entries = nets[name] || [];
    for (const net of entries) {
      if (net.family === "IPv4" && !net.internal) {
        // Prefer typical private LAN ranges (192.168.x.x or 10.x.x.x)
        if (net.address.startsWith("192.168.") || net.address.startsWith("10.")) {
          lanIp = net.address;
          break;
        }
        if (!lanIp) lanIp = net.address;
      }
    }
    if (lanIp?.startsWith("192.168.")) break;
  }

  return NextResponse.json({ lanIp });
}
