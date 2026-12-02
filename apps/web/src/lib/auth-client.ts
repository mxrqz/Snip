import { createAuthClient } from "better-auth/react";

// mesma origem: o Worker serve o SPA e /api/auth/*
export const authClient = createAuthClient();
