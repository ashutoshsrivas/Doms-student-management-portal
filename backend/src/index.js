require('dotenv').config();
require('express-async-errors');
const express = require('express');
const cors = require('cors');
const { sequelize } = require('./config/database');
const bootstrap = require('./bootstrap');
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const sessionRoutes = require('./routes/sessionRoutes');
const studentProfileRoutes = require('./routes/studentProfileRoutes');
const assessmentRoutes = require('./routes/assessmentRoutes');
const rubricRoutes = require('./routes/rubricRoutes');
const mentorRoutes = require('./routes/mentorRoutes');
const announcementRoutes = require('./routes/announcementRoutes');
const jobMatchingRoutes = require('./routes/jobMatchingRoutes');
const sipRoutes = require('./routes/sipRoutes');
const sipRequirementRoutes = require('./routes/sipRequirementRoutes');
const sipQuestionRoutes = require('./routes/sipQuestionRoutes');
const fileManagementRoutes = require('./routes/fileManagementRoutes');
const reportRoutes = require('./routes/reportRoutes');
const publicProfileRoutes = require('./routes/publicProfileRoutes');
const shareLinkRoutes = require('./routes/shareLinkRoutes');
const facultyTaskRoutes = require('./routes/facultyTaskRoutes');
const facultyNoteRoutes = require('./routes/facultyNoteRoutes');
const facultyGroupRoutes = require('./routes/facultyGroupRoutes');
const eventRoutes = require('./routes/eventRoutes');
const landingRoutes = require('./routes/landingRoutes');
const departmentRoutes = require('./routes/departmentRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const classRoutes = require('./routes/classRoutes');
const certificationRoutes = require('./routes/certificationRoutes');
const certificationPublicRoutes = require('./routes/certificationPublicRoutes');
const scheduleRoutes = require('./routes/scheduleRoutes');
const mentorReportRoutes = require('./routes/mentorReportRoutes');
const mentorFeedbackRoutes = require('./routes/mentorFeedbackRoutes');
const notificationPromptRoutes = require('./routes/notificationPromptRoutes');
const nocRoutes = require('./routes/nocRoutes');
const gradeRoutes = require('./routes/gradeRoutes');
const sectionRoutes = require('./routes/sectionRoutes');
const socialMediaRoutes = require('./routes/socialMediaRoutes');
const examRoutes = require('./routes/examRoutes');
const roadmapRoutes = require('./routes/roadmapRoutes');
const formRoutes = require('./routes/formRoutes');
const projectRoutes = require('./routes/projectRoutes');
const formPublicRoutes = require('./routes/formPublicRoutes');
const errorHandler = require('./middleware/errorHandler');

const app = express();

const corsOptions = {
  origin: process.env.FRONTEND_ORIGIN || 'http://localhost:3000',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

// Middleware - CORS must be before routes
app.use(cors(corsOptions));
app.options('*', cors(corsOptions)); // Enable pre-flight for all routes
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Request logging middleware (no bodies, no PII)
if (process.env.NODE_ENV !== 'production') {
  app.use((req, res, next) => {
    if (req.method === 'DELETE' || req.url.includes('certificate') || req.url.includes('submission')) {
      console.log(`[REQUEST] ${req.method} ${req.url}`);
    }
    next();
  });
}

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api', studentProfileRoutes);
app.use('/api/assessments', assessmentRoutes);
app.use('/api/rubrics', rubricRoutes);
app.use('/api/mentor', mentorRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/job-matching', jobMatchingRoutes);
app.use('/api/sip', sipRoutes);
app.use('/api/sip-requirements', sipRequirementRoutes);
app.use('/api/sip-questions', sipQuestionRoutes);
app.use('/api/file-management', fileManagementRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/public', publicProfileRoutes);
app.use('/api/share-links', shareLinkRoutes);
app.use('/api/faculty-tasks', facultyTaskRoutes);
app.use('/api/faculty-notes', facultyNoteRoutes);
app.use('/api/faculty-groups', facultyGroupRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/landing', landingRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/classes', classRoutes);
app.use('/api/certifications', certificationRoutes);
app.use('/api/verify', certificationPublicRoutes); // public, no auth
app.use('/api/schedule', scheduleRoutes);
app.use('/api/mentor-report', mentorReportRoutes);
app.use('/api/mentor-feedback', mentorFeedbackRoutes);
app.use('/api/notification-prompts', notificationPromptRoutes);
app.use('/api/noc', nocRoutes);
app.use('/api/grades', gradeRoutes);
app.use('/api/sections', sectionRoutes);
app.use('/api/social-media', socialMediaRoutes);
app.use('/api/exams', examRoutes);
app.use('/api/roadmap', roadmapRoutes);
app.use('/api/forms', formRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/f', formPublicRoutes); // public, no auth — the form-filling endpoints

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});

// 404 catch-all for debugging
app.use((req, res, next) => {
  console.log(`[404] No route found for: ${req.method} ${req.url}`);
  next();
});

// Error handling
app.use(errorHandler);

// Database sync and server start
const PORT = process.env.PORT || 4000;

async function start() {
  try {
    // Test database connection
    await sequelize.authenticate();
    console.log('Database connection successful');

    // Columns that a model also indexes must exist BEFORE sync runs: sync
    // adds the index, and ADD INDEX on a missing column aborts startup.
    for (const [table, column, ddl] of [
      ['roadmap_milestones', 'user_id', 'CHAR(36) NULL'],
    ]) {
      try {
        await sequelize.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
        console.log(`Added ${column} column to ${table}`);
      } catch (error) {
        const msg = error.message || '';
        if (msg.includes('Duplicate column')) {
          console.log(`${column} column already exists on ${table}`);
        } else if (msg.includes("doesn't exist")) {
          // fresh install — sync creates the table with the column
        } else {
          console.error(`Error adding ${column} to ${table}:`, msg);
        }
      }
    }

    // Sync models - don't use alter due to MySQL key limit (max 64 keys per table)
    await sequelize.sync({ force: false });
    console.log('Database models synced');
    
    // Add rubricId column if it doesn't exist
    try {
      await sequelize.query(`
        ALTER TABLE assessment_submissions 
        ADD COLUMN rubric_id CHAR(36) NULL DEFAULT NULL
      `);
      console.log('Added rubric_id column to assessment_submissions');
    } catch (error) {
      if (error.message && error.message.includes('Duplicate column')) {
        console.log('rubric_id column already exists');
      } else if (!error.message.includes('already exists')) {
        console.error('Error adding rubric_id column:', error.message);
      }
    }

    // Add resume and certificate document columns to student_profiles if missing
    try {
      await sequelize.query(`
        ALTER TABLE student_profiles 
        ADD COLUMN resume VARCHAR(1024) NULL
      `);
      console.log('Added resume column to student_profiles');
    } catch (error) {
      if (error.message && error.message.includes('Duplicate column')) {
        console.log('resume column already exists');
      } else if (!error.message.includes('already exists')) {
        console.error('Error adding resume column:', error.message);
      }
    }

    try {
      await sequelize.query(`
        ALTER TABLE student_profiles
        ADD COLUMN certificate_documents JSON NULL DEFAULT '[]'
      `);
      console.log('Added certificate_documents column to student_profiles');
    } catch (error) {
      if (error.message && error.message.includes('Duplicate column')) {
        console.log('certificate_documents column already exists');
      } else if (!error.message.includes('already exists')) {
        console.error('Error adding certificate_documents column:', error.message);
      }
    }

    // Add sipEnabled column to academic_sessions if missing
    try {
      await sequelize.query(`
        ALTER TABLE academic_sessions
        ADD COLUMN sip_enabled BOOLEAN DEFAULT FALSE
      `);
      console.log('Added sip_enabled column to academic_sessions');
    } catch (error) {
      if (error.message && error.message.includes('Duplicate column')) {
        console.log('sip_enabled column already exists');
      } else if (!error.message.includes('already exists')) {
        console.error('Error adding sip_enabled column:', error.message);
      }
    }

    // Create sip_questions table if missing
    try {
      await sequelize.query(`
        CREATE TABLE IF NOT EXISTS sip_questions (
          id CHAR(36) PRIMARY KEY,
          session_id CHAR(36) NOT NULL,
          question LONGTEXT NOT NULL,
          description LONGTEXT,
          created_by CHAR(36) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (session_id) REFERENCES academic_sessions(id) ON DELETE CASCADE,
          FOREIGN KEY (created_by) REFERENCES users(id)
        )
      `);
      console.log('Created sip_questions table');
    } catch (error) {
      console.log('sip_questions table already exists or error:', error.message);
    }

    // Create sip_question_answers table if missing
    try {
      await sequelize.query(`
        CREATE TABLE IF NOT EXISTS sip_question_answers (
          id CHAR(36) PRIMARY KEY,
          question_id CHAR(36) NOT NULL,
          sip_id CHAR(36) NOT NULL,
          answer_text LONGTEXT,
          answer_document VARCHAR(1024),
          submitted_at TIMESTAMP,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (question_id) REFERENCES sip_questions(id) ON DELETE CASCADE,
          FOREIGN KEY (sip_id) REFERENCES sips(id) ON DELETE CASCADE
        )
      `);
      console.log('Created sip_question_answers table');
    } catch (error) {
      console.log('sip_question_answers table already exists or error:', error.message);
    }

    // Fix assessment_responses foreign key constraint to CASCADE on delete
    try {
      await sequelize.query(`
        ALTER TABLE assessment_responses
        DROP FOREIGN KEY assessment_responses_ibfk_2
      `);
      console.log('Dropped old assessment_responses foreign key');
    } catch (error) {
      if (!error.message.includes("can't find file")) {
        console.log('Could not drop old FK (may already be dropped):', error.message);
      }
    }

    try {
      await sequelize.query(`
        ALTER TABLE assessment_responses
        ADD CONSTRAINT assessment_responses_ibfk_2
        FOREIGN KEY (question_id) REFERENCES assessment_questions(id) ON DELETE CASCADE
      `);
      console.log('Added CASCADE delete constraint to assessment_responses.question_id');
    } catch (error) {
      if (error.message && error.message.includes('Duplicate')) {
        console.log('Constraint already exists');
      } else {
        console.log('Constraint update completed or error:', error.message);
      }
    }

    // Add priority + admin-remark columns to faculty_tasks if missing.
    // sequelize.sync() creates the table on first deploy; these ALTERs are
    // for subsequent deploys to existing installs.
    const facultyTaskColumns = [
      { name: 'priority', ddl: "ENUM('LOW','MEDIUM','HIGH','URGENT') NOT NULL DEFAULT 'MEDIUM'" },
      { name: 'admin_remark', ddl: 'TEXT NULL' },
      { name: 'remarked_at', ddl: 'DATETIME NULL' },
      { name: 'remarked_by', ddl: 'CHAR(36) NULL' },
      { name: 'group_task_id', ddl: 'CHAR(36) NULL' },
      { name: 'shared_completion', ddl: 'BOOLEAN NOT NULL DEFAULT FALSE' },
      { name: 'submitted_late', ddl: 'BOOLEAN NOT NULL DEFAULT FALSE' },
      { name: 'extension_status', ddl: "ENUM('PENDING','APPROVED','REJECTED') NULL" },
      { name: 'extension_requested_deadline', ddl: 'DATETIME NULL' },
      { name: 'extension_request_reason', ddl: 'TEXT NULL' },
      { name: 'extension_requested_at', ddl: 'DATETIME NULL' },
      { name: 'extension_responded_by', ddl: 'CHAR(36) NULL' },
      { name: 'extension_responded_at', ddl: 'DATETIME NULL' },
      { name: 'extension_response_reason', ddl: 'TEXT NULL' },
      // Assigner-side approval of a completed task. Positive-delta
      // effects on the accuracy score only apply once approved_at is set.
      { name: 'approved_at', ddl: 'DATETIME NULL' },
      { name: 'approved_by', ddl: 'CHAR(36) NULL' },
      // Additional supporting documents the assignee can attach after
      // submission — even post-approval. Stored as a JSON array of
      // { url, name, mime, uploadedAt, uploadedBy }.
      { name: 'extra_documents', ddl: "JSON NULL" },
    ];
    for (const col of facultyTaskColumns) {
      try {
        await sequelize.query(`ALTER TABLE faculty_tasks ADD COLUMN ${col.name} ${col.ddl}`);
        console.log(`Added ${col.name} column to faculty_tasks`);
      } catch (error) {
        if (error.message && error.message.includes('Duplicate column')) {
          console.log(`${col.name} column already exists on faculty_tasks`);
        } else if (error.message && error.message.includes("doesn't exist")) {
          // Table not created yet (very first deploy) — sync() will create it
          // with the columns already in place. Safe to ignore.
        } else {
          console.error(`Error adding ${col.name} to faculty_tasks:`, error.message);
        }
      }
    }

    // notification_prompts + notification_prompt_responses: file
    // attachments (added after the tables shipped without them) and
    // FILE prompt type on the ENUM.
    const notificationPromptCols = [
      { name: 'attachment_url', ddl: 'VARCHAR(1024) NULL' },
      { name: 'attachment_name', ddl: 'VARCHAR(255) NULL' },
      { name: 'attachment_mime', ddl: 'VARCHAR(120) NULL' },
    ];
    for (const col of notificationPromptCols) {
      try {
        await sequelize.query(`ALTER TABLE notification_prompts ADD COLUMN ${col.name} ${col.ddl}`);
        console.log(`Added ${col.name} column to notification_prompts`);
      } catch (error) {
        if (error.message && error.message.includes('Duplicate column')) {
          console.log(`${col.name} column already exists on notification_prompts`);
        } else if (error.message && error.message.includes("doesn't exist")) {
          // Table not created yet — sync() will create with columns in place.
        } else {
          console.error(`Error adding ${col.name} to notification_prompts:`, error.message);
        }
      }
    }
    // Add FILE to promptType ENUM
    try {
      await sequelize.query(
        `ALTER TABLE notification_prompts MODIFY COLUMN prompt_type ENUM('ACK','TEXT','CHOICE','FILE') NOT NULL DEFAULT 'ACK'`,
      );
      console.log('notification_prompts.prompt_type ENUM includes FILE');
    } catch (error) {
      if (!(error.message && error.message.includes("doesn't exist"))) {
        console.error('Error updating prompt_type ENUM:', error.message);
      }
    }
    const notificationResponseCols = [
      { name: 'response_file_url', ddl: 'VARCHAR(1024) NULL' },
      { name: 'response_file_name', ddl: 'VARCHAR(255) NULL' },
      { name: 'response_file_mime', ddl: 'VARCHAR(120) NULL' },
    ];
    for (const col of notificationResponseCols) {
      try {
        await sequelize.query(`ALTER TABLE notification_prompt_responses ADD COLUMN ${col.name} ${col.ddl}`);
        console.log(`Added ${col.name} column to notification_prompt_responses`);
      } catch (error) {
        if (error.message && error.message.includes('Duplicate column')) {
          console.log(`${col.name} column already exists on notification_prompt_responses`);
        } else if (error.message && error.message.includes("doesn't exist")) {
          // Table not created yet — sync() will handle it.
        } else {
          console.error(`Error adding ${col.name} to notification_prompt_responses:`, error.message);
        }
      }
    }

    // Add created_by column to mentor_teams if missing — used to scope
    // CHAIR_HEAD monitoring to teams they personally created.
    try {
      await sequelize.query('ALTER TABLE mentor_teams ADD COLUMN created_by CHAR(36) NULL');
      console.log('Added created_by column to mentor_teams');
    } catch (error) {
      if (error.message && error.message.includes('Duplicate column')) {
        console.log('created_by column already exists on mentor_teams');
      } else {
        console.error('Error adding created_by to mentor_teams:', error.message);
      }
    }

    // Event calendar — visibility, session scoping and tags. Additive.
    const eventColumns = [
      { name: 'visibility', ddl: "ENUM('ALL','SPECIFIC_SESSION','HIDE_FROM_STUDENTS') NOT NULL DEFAULT 'ALL'" },
      { name: 'session_id', ddl: 'CHAR(36) NULL' },
      { name: 'tags', ddl: 'JSON NULL' },
    ];
    for (const col of eventColumns) {
      try {
        await sequelize.query(`ALTER TABLE events ADD COLUMN ${col.name} ${col.ddl}`);
        console.log(`Added ${col.name} column to events`);
      } catch (error) {
        if (error.message && error.message.includes('Duplicate column')) {
          console.log(`${col.name} column already exists on events`);
        } else if (error.message && error.message.includes("doesn't exist")) {
          // fresh install — sync() will create the table with the new fields
        } else {
          console.error(`Error adding ${col.name} to events:`, error.message);
        }
      }
    }

    // Assessment distribution — designer + source pointer + assignedBy on
    // assignments so we can attribute which faculty picked which student.
    // Additive. The designed_by/source_assessment_id columns are legacy
    // (the old per-faculty-copy model); kept nullable so old data survives.
    const assessmentColumns = [
      { name: 'designed_by', ddl: 'CHAR(36) NULL' },
      { name: 'source_assessment_id', ddl: 'CHAR(36) NULL' },
    ];
    for (const col of assessmentColumns) {
      try {
        await sequelize.query(`ALTER TABLE assessments ADD COLUMN ${col.name} ${col.ddl}`);
        console.log(`Added ${col.name} column to assessments`);
      } catch (error) {
        if (error.message && error.message.includes('Duplicate column')) {
          console.log(`${col.name} column already exists on assessments`);
        } else if (error.message && error.message.includes("doesn't exist")) {
          // fresh install — sync() will create the table with the new fields
        } else {
          console.error(`Error adding ${col.name} to assessments:`, error.message);
        }
      }
    }
    try {
      await sequelize.query(`ALTER TABLE assessment_assignments ADD COLUMN assigned_by CHAR(36) NULL`);
      console.log('Added assigned_by column to assessment_assignments');
    } catch (error) {
      if (error.message && error.message.includes('Duplicate column')) {
        console.log('assigned_by column already exists on assessment_assignments');
      } else if (error.message && error.message.includes("doesn't exist")) {
        // fresh install — sync will create it
      } else {
        console.error('Error adding assigned_by to assessment_assignments:', error.message);
      }
    }

    // Announcement: optional academic session scoping. Null = visible to all
    // sessions (existing rows). Non-null = only shown to students enrolled
    // in that session.
    try {
      await sequelize.query(`ALTER TABLE announcements ADD COLUMN session_id CHAR(36) NULL`);
      console.log('Added session_id column to announcements');
    } catch (error) {
      if (error.message && error.message.includes('Duplicate column')) {
        console.log('session_id column already exists on announcements');
      } else if (error.message && error.message.includes("doesn't exist")) {
        // fresh install — sync will create it
      } else {
        console.error('Error adding session_id to announcements:', error.message);
      }
    }

    // MentorFeedbackMessage: optional session scoping so re-enrolled
    // mentor-student pairs get a fresh thread per session.
    try {
      await sequelize.query(`ALTER TABLE mentor_feedback_messages ADD COLUMN session_id CHAR(36) NULL`);
      console.log('Added session_id column to mentor_feedback_messages');
    } catch (error) {
      if (error.message && error.message.includes('Duplicate column')) {
        console.log('session_id column already exists on mentor_feedback_messages');
      } else if (error.message && error.message.includes("doesn't exist")) {
        // fresh install — sync will create it
      } else {
        console.error('Error adding session_id to mentor_feedback_messages:', error.message);
      }
    }

    // ShareLink: pin to a specific student session so the public profile
    // doesn't silently switch to the newest enrolment.
    try {
      await sequelize.query(`ALTER TABLE share_links ADD COLUMN student_session_id CHAR(36) NULL`);
      console.log('Added student_session_id column to share_links');
    } catch (error) {
      if (error.message && error.message.includes('Duplicate column')) {
        console.log('student_session_id column already exists on share_links');
      } else if (error.message && error.message.includes("doesn't exist")) {
        // fresh install — sync will create it
      } else {
        console.error('Error adding student_session_id to share_links:', error.message);
      }
    }

    // Add CHAIR_HEAD to the users.requested_role and users.approved_role
    // ENUMs if it isn't already a member. Safe to re-run: MySQL silently
    // succeeds when the new ENUM list already contains every existing value.
    try {
      const ENUM_VALUES = "'ADMIN','HOD','FACULTY','COORDINATOR','PLACEMENT_COORDINATOR','TRAINER','STUDENT','MENTOR','CHAIR_HEAD'";
      await sequelize.query(`ALTER TABLE users MODIFY COLUMN requested_role ENUM(${ENUM_VALUES}) NOT NULL`);
      await sequelize.query(`ALTER TABLE users MODIFY COLUMN approved_role ENUM(${ENUM_VALUES}) NULL`);
      console.log('users.requested_role / approved_role ENUM includes CHAIR_HEAD');
    } catch (e) {
      console.error('Error extending users role ENUMs:', e.message);
    }

    // Class attendance: add an optional student-entered class timing, and
    // widen the (class_id, date) uniqueness to (class_id, date, class_timing)
    // so a class can log multiple periods on the same day. Non-destructive:
    // the new unique index is created before the old one is dropped, and no
    // rows are modified (existing rows default class_timing to '').
    try {
      await sequelize.query(
        `ALTER TABLE class_attendance ADD COLUMN class_timing VARCHAR(100) NOT NULL DEFAULT ''`
      );
      console.log('Added class_timing column to class_attendance');
    } catch (error) {
      if (error.message && error.message.includes('Duplicate column')) {
        console.log('class_timing column already exists on class_attendance');
      } else if (error.message && error.message.includes("doesn't exist")) {
        // fresh install — sync already created it
      } else {
        console.error('Error adding class_timing to class_attendance:', error.message);
      }
    }
    try {
      // Same name Sequelize would generate for the 3-column model index, so a
      // fresh install (where sync already made it) hits "Duplicate key name".
      await sequelize.query(
        `CREATE UNIQUE INDEX class_attendance_class_id_date_class_timing ` +
        `ON class_attendance (class_id, date, class_timing)`
      );
      console.log('Created (class_id, date, class_timing) unique index on class_attendance');
    } catch (error) {
      if (error.message && (error.message.includes('Duplicate key name') || error.message.includes('already exists'))) {
        console.log('class_attendance timing unique index already exists');
      } else if (error.message && error.message.includes("doesn't exist")) {
        // fresh install — sync will create it
      } else {
        console.error('Error creating class_attendance timing index:', error.message);
      }
    }
    try {
      // Drop the old 2-column unique index now that the wider one guards uniqueness.
      await sequelize.query(`DROP INDEX class_attendance_class_id_date ON class_attendance`);
      console.log('Dropped old (class_id, date) unique index on class_attendance');
    } catch (error) {
      if (error.message && (error.message.includes("check that column/key exists") || error.message.includes("doesn't exist") || error.message.includes('Can\'t DROP'))) {
        console.log('old class_attendance (class_id, date) index already absent');
      } else {
        console.error('Error dropping old class_attendance index:', error.message);
      }
    }
    try {
      await sequelize.query(`ALTER TABLE class_attendance ADD COLUMN additional_info TEXT NULL`);
      console.log('Added additional_info column to class_attendance');
    } catch (error) {
      if (error.message && error.message.includes('Duplicate column')) {
        console.log('additional_info column already exists on class_attendance');
      } else if (error.message && error.message.includes("doesn't exist")) {
        // fresh install — sync already created it
      } else {
        console.error('Error adding additional_info to class_attendance:', error.message);
      }
    }
    try {
      await sequelize.query(`ALTER TABLE classes ADD COLUMN total_strength INT NULL`);
      console.log('Added total_strength column to classes');
    } catch (error) {
      if (error.message && error.message.includes('Duplicate column')) {
        console.log('total_strength column already exists on classes');
      } else if (error.message && error.message.includes("doesn't exist")) {
        // fresh install — sync already created it
      } else {
        console.error('Error adding total_strength to classes:', error.message);
      }
    }
    // Certificates granted by faculty wait for approval before a student can
    // see them: widen the status ENUM and record who decided.
    try {
      await sequelize.query(
        `ALTER TABLE certificate_assignments MODIFY COLUMN status ENUM('PENDING','ISSUED','REVOKED','REJECTED') NOT NULL DEFAULT 'ISSUED'`,
      );
      console.log('certificate_assignments.status ENUM is up to date');
    } catch (error) {
      if (error.message && error.message.includes("doesn't exist")) {
        // fresh install — sync creates the table with the right ENUM
      } else {
        console.error('Error updating certificate_assignments.status ENUM:', error.message);
      }
    }
    for (const [column, ddl] of [
      ['approved_by', 'CHAR(36) NULL'],
      ['approved_at', 'DATETIME NULL'],
      ['decision_note', 'TEXT NULL'],
      ['batch_id', 'CHAR(36) NULL'],
    ]) {
      try {
        await sequelize.query(`ALTER TABLE certificate_assignments ADD COLUMN ${column} ${ddl}`);
        console.log(`Added ${column} column to certificate_assignments`);
      } catch (error) {
        if (error.message && error.message.includes('Duplicate column')) {
          console.log(`${column} column already exists on certificate_assignments`);
        } else if (error.message && error.message.includes("doesn't exist")) {
          // fresh install — sync already created it
        } else {
          console.error(`Error adding ${column} to certificate_assignments:`, error.message);
        }
      }
    }
    // Grade scale moved from A/B/C/D/UNAVAILABLE to the 10-point letters.
    // Widening the ENUM keeps every existing value that is still valid.
    try {
      await sequelize.query(
        `ALTER TABLE student_grades MODIFY COLUMN grade ENUM('O','A+','A','B+','B','C','P','F','AB') NOT NULL`,
      );
      console.log('student_grades.grade ENUM is up to date');
    } catch (error) {
      if (error.message && error.message.includes("doesn't exist")) {
        // fresh install — sync creates the table with the right ENUM
      } else {
        console.error('Error updating student_grades.grade ENUM:', error.message);
      }
    }
    try {
      await sequelize.query(`ALTER TABLE users ADD COLUMN social_media_manager TINYINT(1) NOT NULL DEFAULT 0`);
      console.log('Added social_media_manager column to users');
    } catch (error) {
      if (error.message && error.message.includes('Duplicate column')) {
        console.log('social_media_manager column already exists on users');
      } else {
        console.error('Error adding social_media_manager to users:', error.message);
      }
    }
    try {
      await sequelize.query(`ALTER TABLE student_sessions ADD COLUMN section_id CHAR(36) NULL`);
      console.log('Added section_id column to student_sessions');
    } catch (error) {
      if (error.message && error.message.includes('Duplicate column')) {
        console.log('section_id column already exists on student_sessions');
      } else if (error.message && error.message.includes("doesn't exist")) {
        // fresh install — sync already created it
      } else {
        console.error('Error adding section_id to student_sessions:', error.message);
      }
    }
    try {
      await sequelize.query(`ALTER TABLE classes ADD COLUMN noc_count INT NULL`);
      console.log('Added noc_count column to classes');
    } catch (error) {
      if (error.message && error.message.includes('Duplicate column')) {
        console.log('noc_count column already exists on classes');
      } else if (error.message && error.message.includes("doesn't exist")) {
        // fresh install — sync already created it
      } else {
        console.error('Error adding noc_count to classes:', error.message);
      }
    }
    try {
      await sequelize.query(`ALTER TABLE class_attendance ADD COLUMN absent_count INT NOT NULL DEFAULT 0`);
      console.log('Added absent_count column to class_attendance');
    } catch (error) {
      if (error.message && error.message.includes('Duplicate column')) {
        console.log('absent_count column already exists on class_attendance');
      } else if (error.message && error.message.includes("doesn't exist")) {
        // fresh install — sync already created it
      } else {
        console.error('Error adding absent_count to class_attendance:', error.message);
      }
    }

    // SIP: optional No-Objection Certificate upload.
    for (const col of [
      { name: 'noc_url', ddl: 'VARCHAR(1024) NULL' },
      { name: 'noc_file_name', ddl: 'VARCHAR(255) NULL' },
      { name: 'noc_uploaded_at', ddl: 'DATETIME NULL' },
    ]) {
      try {
        await sequelize.query(`ALTER TABLE sips ADD COLUMN ${col.name} ${col.ddl}`);
        console.log(`Added ${col.name} column to sips`);
      } catch (error) {
        if (error.message && error.message.includes('Duplicate column')) {
          console.log(`${col.name} column already exists on sips`);
        } else if (error.message && error.message.includes("doesn't exist")) {
          // fresh install — sync already created it
        } else {
          console.error(`Error adding ${col.name} to sips:`, error.message);
        }
      }
    }

    // Forms: header banner, styling preset, the rotating-QR settings and the
    // scheduled opening time.
    for (const col of [
      { name: 'opens_at', ddl: 'DATETIME NULL' },
      { name: 'header_image_url', ddl: 'VARCHAR(1024) NULL' },
      { name: 'theme', ddl: "VARCHAR(32) NOT NULL DEFAULT 'indigo'" },
      { name: 'require_qr_token', ddl: 'TINYINT(1) NOT NULL DEFAULT 0' },
      { name: 'qr_window_seconds', ddl: 'INT NOT NULL DEFAULT 20' },
      { name: 'display_key', ddl: 'VARCHAR(64) NULL' },
    ]) {
      try {
        await sequelize.query(`ALTER TABLE forms ADD COLUMN ${col.name} ${col.ddl}`);
        console.log(`Added ${col.name} column to forms`);
      } catch (error) {
        if (error.message && error.message.includes('Duplicate column')) {
          console.log(`${col.name} column already exists on forms`);
        } else if (error.message && error.message.includes("doesn't exist")) {
          // fresh install — sync already created it
        } else {
          console.error(`Error adding ${col.name} to forms:`, error.message);
        }
      }
    }

    // Projects: highlight, staff-selected projects, board balancing.
    for (const col of [
      { table: 'project_items', name: 'highlighted', ddl: 'TINYINT(1) NOT NULL DEFAULT 0' },
      { table: 'project_items', name: 'highlight_label', ddl: 'VARCHAR(60) NULL' },
      { table: 'project_items', name: 'selection_mode', ddl: "VARCHAR(16) NOT NULL DEFAULT 'TEAM'" },
      { table: 'project_items', name: 'seats', ddl: 'INT NULL' },
      { table: 'project_rounds', name: 'balance_boards', ddl: 'TINYINT(1) NOT NULL DEFAULT 1' },
      { table: 'project_rounds', name: 'swaps_open', ddl: 'TINYINT(1) NOT NULL DEFAULT 0' },
      { table: 'project_teams', name: 'board', ddl: 'VARCHAR(60) NULL' },
      { table: 'project_rounds', name: 'chat_open', ddl: 'TINYINT(1) NOT NULL DEFAULT 1' },
      { table: 'project_rounds', name: 'rubric', ddl: 'TEXT NULL' },
    ]) {
      try {
        await sequelize.query(`ALTER TABLE ${col.table} ADD COLUMN ${col.name} ${col.ddl}`);
        console.log(`Added ${col.name} column to ${col.table}`);
      } catch (error) {
        if (error.message && error.message.includes('Duplicate column')) {
          // already there
        } else if (error.message && error.message.includes("doesn't exist")) {
          // fresh install — sync already created it
        } else {
          console.error(`Error adding ${col.name} to ${col.table}:`, error.message);
        }
      }
    }

    // Bootstrap default admin user
    // Carry NOCs uploaded through the old SIP-form upload over to the
    // standalone student_nocs table (sync() created it). Idempotent and
    // additive: copies each SIP NOC once, never touches the sips table.
    try {
      const [, meta] = await sequelize.query(`
        INSERT INTO student_nocs
          (id, user_id, student_session_id, noc_url, noc_file_name, uploaded_at, source_sip_id, created_at, updated_at)
        SELECT UUID(), s.created_by, s.student_session_id, s.noc_url, s.noc_file_name,
               COALESCE(s.noc_uploaded_at, s.updated_at), s.id, NOW(), NOW()
        FROM sips s
        WHERE s.noc_url IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM student_nocs n WHERE n.source_sip_id = s.id)
          AND NOT EXISTS (SELECT 1 FROM student_nocs n2
                          WHERE n2.user_id = s.created_by AND n2.student_session_id = s.student_session_id)
      `);
      const copied = meta && typeof meta.affectedRows === 'number' ? meta.affectedRows : 0;
      if (copied) console.log(`Carried ${copied} SIP NOC(s) over to student_nocs`);
    } catch (error) {
      console.error('Error carrying SIP NOCs over to student_nocs:', error.message);
    }

    await bootstrap();

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

start();

module.exports = { app };
