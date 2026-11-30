import { body } from "express-validator";

import { validationErrorHandler } from "../../middleware/validation-handler.js";

export const askValidation = [
    body("question").isString().bail().trim().notEmpty()
        .withMessage("Question is required"),
    validationErrorHandler,
]