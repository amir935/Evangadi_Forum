import * as admin from "../service/admin.service.js";

// Every admin controller does the same thing: call a service, send { success, data }.
const handle = (serviceCall) => async (req, res, next) => {
  try {
    const data = await serviceCall(req);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/me: the frontend uses it to check "am I an admin?"
export const meController = handle((req) => ({ id: req.user.id, isAdmin: true }));

export const overviewController = handle(() => admin.getOverviewService());

export const listUsersController = handle((req) =>
  admin.listUsersService({
    search: req.query.search?.trim() || "",
    filter: req.query.filter || "all",
    page: req.query.page,
  }),
);

export const setMentorController = handle((req) =>
  admin.setMentorService({ userId: Number(req.params.userId), isMentor: req.body.isMentor }),
);

export const deleteUserController = handle((req) =>
  admin.deleteUserService({ userId: Number(req.params.userId), adminId: req.user.id }),
);

export const listStuckController = handle((req) =>
  admin.listStuckService({ search: req.query.search?.trim() || "", page: req.query.page }),
);

export const dismissStuckController = handle((req) =>
  admin.dismissStuckService({ questionHash: req.params.questionHash }),
);

export const stuckDetectorController = handle((req) =>
  admin.setStuckDetectorService({ enabled: req.body.enabled }),
);

export const listDocumentsController = handle((req) =>
  admin.listDocumentsService({ search: req.query.search?.trim() || "", page: req.query.page }),
);

export const deleteDocumentController = handle((req) =>
  admin.deleteDocumentAsAdminService({ documentId: Number(req.params.documentId) }),
);

export const healthController = handle(() => admin.getHealthService());
