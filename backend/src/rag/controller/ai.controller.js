import { StatusCodes } from "http-status-codes";
import { answerQuestion } from "../service/ai.service.js";

export const askController = async (req, res, next) => {
    try {
        const result = await answerQuestion(req.body.question);
        res.status(StatusCodes.OK).json({ success: true, ...result })
    } catch (error) {
        next(error)
    }
}