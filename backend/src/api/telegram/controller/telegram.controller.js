import { creatLinkCode } from "../service/telegram.service.js"

export const createLinkController = async (req, res, next) => {
    try {
        const url = await creatLinkCode(req.user.id);
        res.status(200).json({
            success: true,
            data: { url },
        })
    } catch (error) {
        next(error);
    }
}