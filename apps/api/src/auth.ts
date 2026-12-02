import { betterAuth } from "better-auth";
import { Resend } from "resend";

export const createAuth = (env: Env) =>
  betterAuth({
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BASE_URL,
    trustedOrigins: [env.BASE_URL, ...(env.TRUSTED_ORIGINS?.split(",") ?? [])].map((o) => o.trim()).filter(Boolean),
    emailAndPassword: {
      enabled: true,
      sendResetPassword: async ({ user, url }) => {
        // ponytail: remetente de teste do Resend, troque pelo domínio verificado
        await new Resend(env.RESEND_API_KEY).emails.send({
          from: "Snip <onboarding@resend.dev>",
          to: user.email,
          subject: "Redefinir senha",
          html: `<p>Clique para redefinir sua senha: <a href="${url}">${url}</a></p>`,
        });
      },
    },
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
      },
    },
    account: {
      accountLinking: { enabled: true, trustedProviders: ["google"] },
    },
  });
