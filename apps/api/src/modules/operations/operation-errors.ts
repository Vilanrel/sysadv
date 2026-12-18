/** Safe, public error codes for the legal operations API.
 * Never return Prisma, filesystem or credential errors verbatim to clients. */
const safeCodes = new Set([
  'NOT_FOUND',
  'DUPLICATE_TAX_ID',
  'ALREADY_LINKED',
  'ALREADY_EXISTS',
  'HOLIDAY_ALREADY_EXISTS',
  'CHECKLIST_INCOMPLETE',
  'TASK_ALREADY_DONE',
  'RANGE_TOO_WIDE',
  'FIELD_TOO_LONG',
  'INVALID_ACTIVE',
  'INVALID_ASSIGNEE',
  'INVALID_CHECKLIST_TITLE',
  'INVALID_COMPLETED',
  'INVALID_DATE',
  'INVALID_DESCRIPTION',
  'INVALID_EMAIL',
  'INVALID_EVENT_TYPE',
  'INVALID_INPUT',
  'INVALID_INTERVAL',
  'INVALID_KIND',
  'INVALID_NAME',
  'INVALID_PERSON',
  'INVALID_PHONE',
  'INVALID_PRIORITY',
  'INVALID_PROCESS',
  'INVALID_REFERENCE',
  'INVALID_REQUIRED',
  'INVALID_RESPONSIBLE',
  'INVALID_ROLE',
  'INVALID_STATE',
  'INVALID_STATUS',
  'INVALID_TASK_TRANSITION',
  'INVALID_TAX_ID',
  'INVALID_TAX_ID_FOR_KIND',
  'INVALID_TEXT',
  'INVALID_TITLE',
  'INVALID_URL',
  'INVALID_ZIP_CODE',
  'VERSION_NOT_FOUND',
  'PROCESS_NOT_FOUND',
  'AGENT_NOT_CONFIGURED',
  'VERSION_CONFLICT',
  'MISSING_VARIABLES',
  'CONNECTOR_NOT_IMPLEMENTED',
  'SOURCE_INACTIVE',
  'SOURCE_URL_NOT_CONFIGURED',
  'CALCULATION_NOT_VALIDATED',
  'EMPTY_DOCX',
  'EMPTY_FILE',
  'EMPTY_PJC_FILE',
  'FILE_CORRUPT',
  'FILE_REQUIRED',
  'FILE_TOO_LARGE',
  'FORBIDDEN',
  'INVALID_BLOCK',
  'INVALID_DOCX',
  'INVALID_ENCRYPTED_SECRET',
  'INVALID_FILE_TYPE',
  'INVALID_PJC_FILE',
  'INVALID_STORAGE_PATH',
  'JUDICIAL_CONNECTOR_USE_AUTHORIZED_MODULE',
  'MIME_MISMATCH',
  'PROCESS_REQUIRED',
  'TEMPLATE_REQUIRED',
]);
const conflicts = new Set([
  'DUPLICATE_TAX_ID',
  'ALREADY_LINKED',
  'ALREADY_EXISTS',
  'HOLIDAY_ALREADY_EXISTS',
  'VERSION_CONFLICT',
  'SOURCE_INACTIVE',
  'AGENT_NOT_CONFIGURED',
]);
const notFound = new Set(['NOT_FOUND', 'VERSION_NOT_FOUND', 'PROCESS_NOT_FOUND']);
const unprocessable = new Set(['MISSING_VARIABLES', 'CONNECTOR_NOT_IMPLEMENTED']);
export function safeOperationError(error: unknown): { status: number; error: string } {
  const code = error instanceof Error ? error.message : '';
  if (!safeCodes.has(code)) return { status: 500, error: 'INTERNAL_ERROR' };
  return {
    status: notFound.has(code)
      ? 404
      : conflicts.has(code)
        ? 409
        : unprocessable.has(code)
          ? 422
          : code === 'FORBIDDEN'
            ? 403
            : 400,
    error: code,
  };
}
