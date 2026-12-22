import { NextResponse } from "next/server";
import fs from "fs";
import { stat } from "fs/promises";
import path from "path";
import { Readable } from "stream";

const MIME_BY_EXT: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  ogg: "video/ogg",
};

function resolveSafeFile(filename: string): { filePath: string; contentType: string } | null {
  if (!/^[a-zA-Z0-9._-]+$/.test(filename) || filename.includes("..")) {
    return null;
  }
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  const contentType = MIME_BY_EXT[ext];
  if (!contentType) return null;

  const baseDir = path.join(process.cwd(), "public", "uploads", "videos");
  const filePath = path.join(baseDir, filename);
  if (!filePath.startsWith(baseDir + path.sep)) return null;

  return { filePath, contentType };
}

export async function HEAD(
  _request: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const resolved = resolveSafeFile(filename);
  if (!resolved) {
    return new NextResponse(null, { status: 400 });
  }
  try {
    const info = await stat(resolved.filePath);
    return new NextResponse(null, {
      status: 200,
      headers: {
        "Content-Type": resolved.contentType,
        "Content-Length": String(info.size),
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const resolved = resolveSafeFile(filename);
  if (!resolved) {
    return NextResponse.json({ error: "Arquivo inválido." }, { status: 400 });
  }

  let fileSize: number;
  try {
    const info = await stat(resolved.filePath);
    fileSize = info.size;
  } catch {
    return NextResponse.json({ error: "Vídeo não encontrado." }, { status: 404 });
  }

  const rangeHeader = request.headers.get("range");

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${fileSize}` },
      });
    }

    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(Number(match[2]), fileSize - 1) : fileSize - 1;

    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${fileSize}` },
      });
    }

    const chunkSize = end - start + 1;
    const nodeStream = fs.createReadStream(resolved.filePath, { start, end });
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;

    return new NextResponse(webStream, {
      status: 206,
      headers: {
        "Content-Type": resolved.contentType,
        "Content-Length": String(chunkSize),
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=3600",
      },
    });
  }

  const nodeStream = fs.createReadStream(resolved.filePath);
  const webStream = Readable.toWeb(nodeStream) as ReadableStream;

  return new NextResponse(webStream, {
    status: 200,
    headers: {
      "Content-Type": resolved.contentType,
      "Content-Length": String(fileSize),
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
