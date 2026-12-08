import { StatusCodes } from "http-status-codes";
import {
  createAnswerService,
  updateAnswerService,
  deleteAnswerService,
} from "../service/answer.service.js";

export const createAnswerController = async (req, res, next) => {
  try {
    const { questionId, content } = req.body;

    const answer = await createAnswerService({
      questionId: Number(questionId),
      content,
      userId: req.user.id,
    });

    res.status(StatusCodes.CREATED).json({
      success: true,
      message: "Answer posted successfully",
      data: answer,
    });
  } catch (error) {
    next(error);
  }
};

export const updateAnswerController = async (req, res, next) => {
  try {
    const answer = await updateAnswerService({
      answerId: Number(req.params.answerId),
      content: req.body.content,
      userId: req.user.id,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Answer updated successfully",
      data: answer,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAnswerController = async (req, res, next) => {
  try {
    await deleteAnswerService({
      answerId: Number(req.params.answerId),
      userId: req.user.id,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Answer deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};
