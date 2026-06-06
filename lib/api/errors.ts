/**
 * lib/api/errors.ts
 *
 * Shared route-handler error mapper. Maps the project's typed auth errors and
 * any error carrying an `httpStatus` property (e.g. WrapUpClosedError,
 * AlreadySubmittedError) to the right HTTP status; everything else → 500.
 */

import { NextResponse } from "next/server";

export function apiError(error: unknown, tag: string): Response {
  if (error instanceof Error) {
    if (error.name === "UnauthenticatedError") {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error.name === "ForbiddenError") {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    const httpStatus = (error as Error & { httpStatus?: number }).httpStatus;
    if (httpStatus) {
      return NextResponse.json({ error: error.message }, { status: httpStatus });
    }
  }
  console.error(tag, error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}
