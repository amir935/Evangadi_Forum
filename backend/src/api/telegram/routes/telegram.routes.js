import express from "express";
import { createLinkController } from "../controller/telegram.controller.js";

const router = express.Router();

router.post("/link", createLinkController);

export default router;