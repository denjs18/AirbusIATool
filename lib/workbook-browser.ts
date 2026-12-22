/**
 * Lecture d'un classeur depuis le navigateur.
 *
 * Isolée de lib/workbook.ts parce que le paquet de lecture xlsx a un point
 * d'entrée par environnement : les règles restent ainsi testables côté Node.
 * Le classeur est lu dans l'onglet, il ne quitte pas le poste.
 */
import readXlsxFile from "read-excel-file/browser";
import { readSheets, type WorkbookParseResult } from "./workbook";

export async function readLibraryWorkbook(file: File): Promise<WorkbookParseResult> {
  return readSheets(await readXlsxFile(file));
}
