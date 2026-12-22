// RJ-11.4: a app regista e retira o token do telemóvel para receber notificações.
//   POST   /api/push/token { token, platform, lang } -> guarda (ou atualiza) o token e a língua deste telemóvel
//   DELETE /api/push/token { token }            -> deixa de enviar para este telemóvel
import { Router } from "express";
import { requireAuth } from "../auth.js";
import { isExpoPushToken, pushLang } from "../services/push-logic.js";
import { removeToken, saveToken } from "../services/push-service.js";

const router = Router();
router.use(requireAuth);

router.post("/token", async (req: any, res) => {
  const token = req.body?.token;
  if (!isExpoPushToken(token)) return res.status(400).json({ message: "Token inválido." });
  const platform = ["ios", "android"].includes(req.body?.platform) ? req.body.platform : null;
  await saveToken(Number(req.user.id), token, platform, pushLang(req.body?.lang), req.member ? Number(req.member.id) : null);
  res.json({ ok: true });
});

router.delete("/token", async (req: any, res) => {
  const token = req.body?.token;
  if (!isExpoPushToken(token)) return res.status(400).json({ message: "Token inválido." });
  await removeToken(Number(req.user.id), token);
  res.json({ ok: true });
});

export default router;
