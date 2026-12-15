import { createServerFn } from "@tanstack/react-start";
import { readPublicRules } from "./required-docs.server";

export const getPublicRules = createServerFn({ method: "GET" }).handler(async () => readPublicRules());
