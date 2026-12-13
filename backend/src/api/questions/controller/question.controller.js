import { StatusCodes } from "http-status-codes";
import {
  createQuestionService,
  updateQuestionService,
  deleteQuestionService,
  listQuestionsService,
  questionStatsService,
  getSingleQuestionService,
  getSimilarQuestionsService,
  searchQuestionsSemanticService,
  RECOMMEND_THRESHOLD,
} from "../service/question.service.js";
import {
  assessAnswerAgainstQuestionService,
  generateQuestionDraftCoachService,
} from "../service/geminiTextCoach.service.js";

export const createQuestionController = async (req, res, next) => {
  try {
    const question = await createQuestionService({
      userId: req.user.id,
      title: req.body.title,
      body: req.body.content,
    });
    res.status(StatusCodes.CREATED).json({
      success: true,
      message: "Question posted successfully.",
      data: question,
    });
  } catch (error) {
    next(error);
  }
};

export const updateQuestionController = async (req, res, next) => {
  try {
    const { questionHash } = req.params;

    const question = await updateQuestionService({
      questionHash,
      userId: req.user.id,
      title: req.body.title,
      body: req.body.content,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Question updated successfully.",
      data: question,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteQuestionController = async (req, res, next) => {
  try {
    const { questionHash } = req.params;

    await deleteQuestionService({
      questionHash,
      userId: req.user.id,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Question deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};

export const listQuestionsController = async (req, res, next) => {
  try {
    const result = await listQuestionsService({
      userId: req.user.id,
      search: req.query.search,
      mine: req.query.mine === "true" || req.query.mine === "1",
      limit: req.query.limit,
      page: req.query.page,
    });
    res.status(StatusCodes.OK).json({
      success: true,
      count: result.questions.length,
      ...result, // questions, total, page, pageSize, totalPages
    });
  } catch (error) {
    next(error);
  }
};

export const getSingleQuestionController = async (req, res, next) => {
  try {
    const { questionHash } = req.params;
    const result = await getSingleQuestionService({
      questionHash,
      currentUserId: req.user.id,
    });
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Question fetched successfully",
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

export const assessAnswerFitController = async (req, res, next) => {
  try {
    const { questionHash } = req.params;
    const { answerText } = req.body;
    const data = await assessAnswerAgainstQuestionService({
      questionHash,
      answerText,
    });
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Answer fit assessed",
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const generateQuestionDraftCoachController = async (req, res, next) => {
  try {
    const data = await generateQuestionDraftCoachService({
      title: req.body.title,
      content: req.body.content,
    });
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Draft suggestions generated",
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const getSimilarQuestionsController = async (req, res, next) => {
  try {
    const { questionHash } = req.params;
    const k = req.query.k ? parseInt(req.query.k, 10) : 5;
    const threshold = req.query.threshold
      ? parseFloat(req.query.threshold)
      : RECOMMEND_THRESHOLD;
    const result = await getSimilarQuestionsService({
      questionHash,
      k,
      threshold,
      currentUserId: req.user.id,
    });
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Similar questions fetched successfully",
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

export const searchQuestionsSemanticController = async (req, res, next) => {
  try {
    const k = req.query.k ? parseInt(req.query.k, 10) : 5;
    const threshold = req.query.threshold
      ? parseFloat(req.query.threshold)
      : RECOMMEND_THRESHOLD;
    const result = await searchQuestionsSemanticService({
      query: req.query.query,
      k,
      threshold,
      currentUserId: req.user.id,
    });
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Semantic search completed successfully",
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

export const questionStatsController = async (req, res, next) => {
  try {
    const stats = await questionStatsService({ userId: req.user.id });
    res.status(StatusCodes.OK).json({ success: true, stats });
  } catch (error) {
    next(error);
  }
};
