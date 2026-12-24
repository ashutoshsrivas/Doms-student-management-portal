// Project details with their files, and files shared on board notices.
//
// A project's files can be added by the faculty who proposed it (matched by
// the email on the project), by faculty on its mentor board, and by staff.
// Board faculty attach files to a notice to share them with students.
// Students never see who proposed a project or who uploaded a file.
const { Op } = require('sequelize');
const {
  ProjectRound, ProjectItem, ProjectBoardPost, ProjectFile, StudentSession, User,
} = require('../models');
const { uploadToS3 } = require('../utils/s3Upload');
const { _h } = require('./projectController');
const { canView, boardsOfUser, sameBoard } = require('./projectSwapController');

const { canManage, fullName, fail, handle } = _h;

const shapeFile = (f, viewer, admin, uploaders) => ({
  id: f.id,
  name: f.name,
  url: f.url,
  size: f.size,
  mimeType: f.mimeType,
  createdAt: f.createdAt,
  // Only staff see who uploaded it.
  ...(uploaders ? { uploadedBy: uploaders.get(f.uploadedBy) || 'Staff' } : {}),
  canDelete: !!viewer && (admin || f.uploadedBy === viewer),
});

async function uploaderNames(files) {
  const users = await User.findAll({ where: { id: { [Op.in]: [...new Set(files.map((f) => f.uploadedBy))] } }, attributes: ['id', 'firstName', 'lastName', 'email'] });
  return new Map(users.map((u) => [u.id, fullName(u)]));
}

// Files for a set of board notices, for the notice lists.
async function filesForPosts(postIds, viewer, admin, staff) {
  if (!postIds.length) return new Map();
  const files = await ProjectFile.findAll({ where: { postId: { [Op.in]: postIds } }, order: [['createdAt', 'ASC']] });
  const names = staff ? await uploaderNames(files) : null;
  const out = new Map();
  for (const f of files) out.set(f.postId, [...(out.get(f.postId) || []), shapeFile(f, viewer, admin, names)]);
  return out;
}

async function canEditProject(user, project) {
  if (canManage(user)) return true;
  if (user.role === 'STUDENT') return false;
  const me = await User.findByPk(user.id, { attributes: ['email'] });
  if (me && project.facultyEmail && me.email.trim().toLowerCase() === project.facultyEmail.trim().toLowerCase()) return true;
  const boards = await boardsOfUser(project.roundId, user.id);
  return boards.some((b) => sameBoard(b, project.mentorBoard));
}

async function storeFile(req, folder) {
  const f = req.file;
  if (!f) return null;
  const url = await uploadToS3(f.buffer, f.originalname, f.mimetype, folder);
  return { name: String(f.originalname || 'file').slice(0, 255), url, size: f.size, mimeType: f.mimetype };
}

// Multer errors (too big, wrong type) as a plain message.
const withUpload = (mw) => (req, res, next) => mw(req, res, (err) => {
  if (!err) return next();
  const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Files can be up to 25 MB' : err.message || 'Upload failed';
  return res.status(400).json({ message: msg });
});

const projectFileController = {
  withUpload,

  // Everything about one project, for the details window.
  detail: handle('projectDetail', async (req, res) => {
    const project = await ProjectItem.findByPk(req.params.projectId);
    if (!project) return fail(res, 404, 'Project not found');
    const round = await ProjectRound.findByPk(project.roundId);
    const student = req.user.role === 'STUDENT';
    if (student) {
      const enrolled = round && await StudentSession.findOne({ where: { userId: req.user.id, academicSessionId: round.academicSessionId, status: 'ONBOARDED' } });
      if (!enrolled || round.status === 'DRAFT') return fail(res, 404, 'Project not found');
    } else if (!canView(req.user)) {
      return fail(res, 403, 'Not authorized');
    }
    const admin = canManage(req.user);
    const files = await ProjectFile.findAll({ where: { projectId: project.id }, order: [['createdAt', 'ASC']] });
    const names = student ? null : await uploaderNames(files);
    res.json({
      project: {
        id: project.id,
        code: project.code,
        title: project.title,
        domain: project.domain,
        problem: project.problem,
        expectedOutput: project.expectedOutput,
        industryPartner: project.industryPartner,
        roles: project.roles,
        skills: project.skills,
        notes: project.notes,
        board: (project.mentorBoard || '').trim() || null,
        selectionMode: project.selectionMode === 'SELECTION' ? 'SELECTION' : 'TEAM',
      },
      files: files.map((f) => shapeFile(f, req.user.id, admin, names)),
      canUpload: !student && await canEditProject(req.user, project),
    });
  }),

  uploadProjectFile: handle('uploadProjectFile', async (req, res) => {
    const project = await ProjectItem.findByPk(req.params.projectId);
    if (!project) return fail(res, 404, 'Project not found');
    if (!(await canEditProject(req.user, project))) return fail(res, 403, 'Only the project\'s board, the faculty who proposed it, or staff can add files');
    const stored = await storeFile(req, 'project-files');
    if (!stored) return fail(res, 400, 'Choose a file');
    await ProjectFile.create({ roundId: project.roundId, projectId: project.id, uploadedBy: req.user.id, ...stored });
    res.status(201).json({ message: `${stored.name} added` });
  }),

  uploadPostFile: handle('uploadPostFile', async (req, res) => {
    const post = await ProjectBoardPost.findByPk(req.params.postId);
    if (!post) return fail(res, 404, 'Notice not found');
    if (!canManage(req.user) && post.authorId !== req.user.id) return fail(res, 403, 'Only the person who posted it can add files');
    const stored = await storeFile(req, 'project-files');
    if (!stored) return fail(res, 400, 'Choose a file');
    await ProjectFile.create({ roundId: post.roundId, postId: post.id, uploadedBy: req.user.id, ...stored });
    res.status(201).json({ message: `${stored.name} attached` });
  }),

  // Takes the file off the project or notice. The stored copy is kept.
  deleteFile: handle('deleteFile', async (req, res) => {
    const file = await ProjectFile.findByPk(req.params.fileId);
    if (!file) return fail(res, 404, 'File not found');
    if (!canManage(req.user) && file.uploadedBy !== req.user.id) return fail(res, 403, 'Only the person who added it can remove it');
    await file.destroy();
    res.json({ message: 'File removed' });
  }),
};

module.exports = projectFileController;
module.exports.filesForPosts = filesForPosts;
module.exports.canEditProject = canEditProject;
