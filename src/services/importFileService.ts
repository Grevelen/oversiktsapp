import { Share } from "react-native";

export type PickedSpreadsheetFile =
  | { kind: "canceled" }
  | {
      kind: "picked";
      fileName: string;
      format: "excel" | "csv";
      base64?: string;
      text?: string;
    };

const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8 MB safety limit

export class ImportFileError extends Error {
  code:
    | "NATIVE_UNAVAILABLE"
    | "UNSUPPORTED_FORMAT"
    | "FILE_TOO_LARGE"
    | "READ_FAILED";

  constructor(
    code:
      | "NATIVE_UNAVAILABLE"
      | "UNSUPPORTED_FORMAT"
      | "FILE_TOO_LARGE"
      | "READ_FAILED",
    message: string,
  ) {
    super(message);
    this.code = code;
  }
}

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf(".");
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : "";
}

/**
 * Picks an Excel (.xlsx / .xls) or CSV (.csv / .txt) file locally on-device.
 * Native modules are loaded lazily so older OTA binaries without these native
 * packages never crash on startup and can show a clear upgrade notice instead.
 */
export async function pickSpreadsheetFile(): Promise<PickedSpreadsheetFile> {
  let DocumentPicker: typeof import("expo-document-picker");
  let FileSystem: typeof import("expo-file-system");

  try {
    DocumentPicker = require("expo-document-picker");
    FileSystem = require("expo-file-system");
  } catch {
    throw new ImportFileError(
      "NATIVE_UNAVAILABLE",
      "Document picker requires an updated app build.",
    );
  }

  let result: Awaited<ReturnType<typeof DocumentPicker.getDocumentAsync>>;
  try {
    result = await DocumentPicker.getDocumentAsync({
      type: [
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.ms-excel",
        "text/csv",
        "text/comma-separated-values",
        "text/tab-separated-values",
        "text/plain",
        "*/*",
      ],
      copyToCacheDirectory: true,
      multiple: false,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/native module|ExpoDocumentPicker|Cannot find/i.test(msg)) {
      throw new ImportFileError("NATIVE_UNAVAILABLE", msg);
    }
    throw new ImportFileError("READ_FAILED", msg);
  }

  if (result.canceled || !result.assets?.length) {
    return { kind: "canceled" };
  }

  const asset = result.assets[0];
  const fileName = asset.name || "import.xlsx";
  const ext = getFileExtension(fileName);
  const mime = (asset.mimeType || "").toLowerCase();

  if (typeof asset.size === "number" && asset.size > MAX_FILE_BYTES) {
    throw new ImportFileError(
      "FILE_TOO_LARGE",
      `File exceeds ${Math.round(MAX_FILE_BYTES / (1024 * 1024))} MB.`,
    );
  }

  const isExcel =
    ext === "xlsx" ||
    ext === "xls" ||
    ext === "xlsm" ||
    mime.includes("spreadsheet") ||
    mime.includes("excel");

  const isCsv =
    ext === "csv" ||
    ext === "tsv" ||
    ext === "txt" ||
    mime.includes("csv") ||
    mime.includes("tab-separated") ||
    mime === "text/plain";

  if (!isExcel && !isCsv) {
    throw new ImportFileError("UNSUPPORTED_FORMAT", fileName);
  }

  try {
    const file = new FileSystem.File(asset.uri);
    if (isExcel) {
      const base64 = await file.base64();
      return { kind: "picked", fileName, format: "excel", base64 };
    }
    const text = await file.text();
    return { kind: "picked", fileName, format: "csv", text };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/native module|ExpoFileSystem|Cannot find/i.test(msg)) {
      throw new ImportFileError("NATIVE_UNAVAILABLE", msg);
    }
    throw new ImportFileError("READ_FAILED", msg);
  }
}

/**
 * Copies text to clipboard using expo-clipboard when available, falling back
 * to the native Share sheet on older OTA binaries.
 */
export async function copyTextWithFallback(
  text: string,
  shareTitle: string,
): Promise<"copied" | "shared"> {
  try {
    const Clipboard: typeof import("expo-clipboard") = require("expo-clipboard");
    if (Clipboard && typeof Clipboard.setStringAsync === "function") {
      await Clipboard.setStringAsync(text);
      return "copied";
    }
  } catch {
    // Fall back to Share sheet if native clipboard module isn't compiled in yet
  }
  await Share.share({ title: shareTitle, message: text });
  return "shared";
}
