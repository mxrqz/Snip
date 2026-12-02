import { betterAuth } from "better-auth";

export const createAuth = (env: Env) =>
  betterAuth({
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BASE_URL,
    trustedOrigins: [env.BASE_URL, ...(env.TRUSTED_ORIGINS?.split(",") ?? [])].map((o) => o.trim()).filter(Boolean),
    emailAndPassword: {
      enabled: true,
      sendResetPassword: async ({ user, url }) => {
        await env.EMAIL.send({
          from: { email: env.MAIL_FROM, name: "Snip" },
          to: user.email,
          subject: "Redefinir senha",
          html: `<p>Clique para redefinir sua senha: <a href="${url}">${url}</a></p>`,
          text: `Redefina sua senha: ${url}`,
        });
      },
    },
  });
