const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

const Role = sequelize.define('Role', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  name: {
    type: DataTypes.ENUM(
      'ADMIN',
      'HOD',
      'FACULTY',
      'COORDINATOR',
      'PLACEMENT_COORDINATOR',
      'TRAINER',
      'STUDENT',
      'MENTOR'
    ),
    allowNull: false,
    unique: true,
  },
  description: {
    type: DataTypes.TEXT,
  },
  permissions: {
    type: DataTypes.JSON,
    defaultValue: {},
  },
}, {
  tableName: 'roles',
  timestamps: true,
  underscored: true,
});

const User = sequelize.define('User', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  email: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: {
      isEmail: true,
    },
  },
  password: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  firstName: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  lastName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  phoneNumber: {
    type: DataTypes.STRING,
  },
  profileImage: {
    type: DataTypes.STRING,
  },
  department: {
    type: DataTypes.STRING,
  },
  employeeId: {
    type: DataTypes.STRING,
    unique: true,
    allowNull: true,
  },
  registrationNumber: {
    type: DataTypes.STRING,
    unique: true,
    allowNull: true,
  },
  status: {
    type: DataTypes.ENUM('PENDING', 'APPROVED', 'REJECTED', 'ACTIVE', 'INACTIVE'),
    defaultValue: 'PENDING',
  },
  requestedRole: {
    type: DataTypes.ENUM(
      'ADMIN',
      'HOD',
      'FACULTY',
      'COORDINATOR',
      'PLACEMENT_COORDINATOR',
      'TRAINER',
      'STUDENT',
      'MENTOR',
      'CHAIR_HEAD'
    ),
    allowNull: false,
  },
  approvedRole: {
    type: DataTypes.ENUM(
      'ADMIN',
      'HOD',
      'FACULTY',
      'COORDINATOR',
      'PLACEMENT_COORDINATOR',
      'TRAINER',
      'STUDENT',
      'MENTOR',
      'CHAIR_HEAD'
    ),
    allowNull: true,
  },
  lastLogin: {
    type: DataTypes.DATE,
  },
  lastPasswordChange: {
    type: DataTypes.DATE,
  },
  // Social-media responsibility: see every contribution and event, export
   // reports, and edit them. Granted by an admin on /admin/access.
  socialMediaManager: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    allowNull: false,
  },
  isVerified: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  verificationToken: {
    type: DataTypes.STRING,
  },
  resetPasswordToken: {
    type: DataTypes.STRING,
  },
  resetPasswordExpires: {
    type: DataTypes.DATE,
  },
  metadata: {
    type: DataTypes.JSON,
    defaultValue: {},
  },
}, {
  tableName: 'users',
  timestamps: true,
  underscored: true,
  hooks: {
    beforeCreate: async (user) => {
      const salt = await bcrypt.genSalt(10);
      user.password = await bcrypt.hash(user.password, salt);
    },
    beforeUpdate: async (user) => {
      // Only hash password if it has been changed
      if (user.changed('password')) {
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(user.password, salt);
      }
    },
  },
});

// Add instance method to compare password
User.prototype.comparePassword = async function(password) {
  return bcrypt.compare(password, this.password);
};

const AcademicSession = sequelize.define('AcademicSession', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  startDate: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  endDate: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  description: {
    type: DataTypes.TEXT,
  },
  registrationToken: {
    type: DataTypes.STRING,
    unique: true,
    allowNull: true,
  },
  sipEnabled: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
}, {
  tableName: 'academic_sessions',
  timestamps: true,
  underscored: true,
});

const StudentSession = sequelize.define('StudentSession', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  status: {
    type: DataTypes.ENUM('ONBOARDED', 'DROPPED', 'COMPLETED', 'PENDING'),
    defaultValue: 'ONBOARDED',
  },
  enrollmentDate: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
  onboardedBy: {
    type: DataTypes.UUID,
    allowNull: true,
  },
  // Section the student belongs to inside this session (SessionSection).
  // Purely a label/grouping — nothing else keys off it.
  sectionId: {
    type: DataTypes.UUID,
    allowNull: true,
  },
}, {
  tableName: 'student_sessions',
  timestamps: true,
  underscored: true,
});

const UserRole = sequelize.define('UserRole', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
}, {
  tableName: 'user_roles',
  timestamps: true,
  underscored: true,
});

const StudentProfile = sequelize.define('StudentProfile', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  // Personal Background
  fatherName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  fatherOccupation: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  fatherOccupationDescription: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  motherName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  motherOccupation: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  motherOccupationDescription: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  guardianPhone: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  residentialStatus: {
    type: DataTypes.ENUM('HOSTELLER', 'DAY_SCHOLAR', 'OTHER'),
    allowNull: true,
  },
  // Professional Profile
  aboutMe: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  careerObjective: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  interests: {
    type: DataTypes.JSON,
    defaultValue: [],
    get() {
      const rawValue = this.getDataValue('interests');
      if (typeof rawValue === 'string') {
        try {
          return JSON.parse(rawValue);
        } catch (e) {
          return [];
        }
      }
      return Array.isArray(rawValue) ? rawValue : [];
    },
  },
  // Skills & Expertise
  skills: {
    type: DataTypes.JSON,
    defaultValue: [],
    get() {
      const rawValue = this.getDataValue('skills');
      if (typeof rawValue === 'string') {
        try {
          return JSON.parse(rawValue);
        } catch (e) {
          return [];
        }
      }
      return Array.isArray(rawValue) ? rawValue : [];
    },
  },
  coScholasticExpertise: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  coScholasticDescription: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  // Work Experience
  hasWorkExperience: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  workExperiences: {
    type: DataTypes.JSON,
    defaultValue: [],
    get() {
      const rawValue = this.getDataValue('workExperiences');
      if (typeof rawValue === 'string') {
        try {
          return JSON.parse(rawValue);
        } catch (e) {
          return [];
        }
      }
      return Array.isArray(rawValue) ? rawValue : [];
    },
  },
  // Achievements & Activities
  achievements: {
    type: DataTypes.JSON,
    defaultValue: [],
    get() {
      const rawValue = this.getDataValue('achievements');
      if (typeof rawValue === 'string') {
        try {
          return JSON.parse(rawValue);
        } catch (e) {
          return [];
        }
      }
      return Array.isArray(rawValue) ? rawValue : [];
    },
  },
  certifications: {
    type: DataTypes.JSON,
    defaultValue: [],
    get() {
      const rawValue = this.getDataValue('certifications');
      if (typeof rawValue === 'string') {
        try {
          return JSON.parse(rawValue);
        } catch (e) {
          return [];
        }
      }
      return Array.isArray(rawValue) ? rawValue : [];
    },
  },
  resume: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  certificateDocuments: {
    type: DataTypes.JSON,
    defaultValue: [],
    get() {
      const rawValue = this.getDataValue('certificateDocuments');
      if (typeof rawValue === 'string') {
        try {
          return JSON.parse(rawValue);
        } catch (e) {
          return [];
        }
      }
      return Array.isArray(rawValue) ? rawValue : [];
    },
  },
  projects: {
    type: DataTypes.JSON,
    defaultValue: [],
    get() {
      const rawValue = this.getDataValue('projects');
      if (typeof rawValue === 'string') {
        try {
          return JSON.parse(rawValue);
        } catch (e) {
          return [];
        }
      }
      return Array.isArray(rawValue) ? rawValue : [];
    },
  },
  positionsOfResponsibility: {
    type: DataTypes.JSON,
    defaultValue: [],
    get() {
      const rawValue = this.getDataValue('positionsOfResponsibility');
      if (typeof rawValue === 'string') {
        try {
          return JSON.parse(rawValue);
        } catch (e) {
          return [];
        }
      }
      return Array.isArray(rawValue) ? rawValue : [];
    },
  },
  // Online Presence
  linkedin: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  github: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  portfolio: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  coursera: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  otherLinks: {
    type: DataTypes.JSON,
    defaultValue: [],
    get() {
      const rawValue = this.getDataValue('otherLinks');
      if (typeof rawValue === 'string') {
        try {
          return JSON.parse(rawValue);
        } catch (e) {
          return [];
        }
      }
      return Array.isArray(rawValue) ? rawValue : [];
    },
  },
  // Additional
  languagesKnown: {
    type: DataTypes.JSON,
    defaultValue: [],
    get() {
      const rawValue = this.getDataValue('languagesKnown');
      if (typeof rawValue === 'string') {
        try {
          return JSON.parse(rawValue);
        } catch (e) {
          return [];
        }
      }
      return Array.isArray(rawValue) ? rawValue : [];
    },
  },
  hobbies: {
    type: DataTypes.JSON,
    defaultValue: [],
    get() {
      const rawValue = this.getDataValue('hobbies');
      if (typeof rawValue === 'string') {
        try {
          return JSON.parse(rawValue);
        } catch (e) {
          return [];
        }
      }
      return Array.isArray(rawValue) ? rawValue : [];
    },
  },
  strengths: {
    type: DataTypes.JSON,
    defaultValue: [],
    get() {
      const rawValue = this.getDataValue('strengths');
      if (typeof rawValue === 'string') {
        try {
          return JSON.parse(rawValue);
        } catch (e) {
          return [];
        }
      }
      return Array.isArray(rawValue) ? rawValue : [];
    },
  },
  areasOfImprovement: {
    type: DataTypes.JSON,
    defaultValue: [],
    get() {
      const rawValue = this.getDataValue('areasOfImprovement');
      if (typeof rawValue === 'string') {
        try {
          return JSON.parse(rawValue);
        } catch (e) {
          return [];
        }
      }
      return Array.isArray(rawValue) ? rawValue : [];
    },
  },
}, {
  tableName: 'student_profiles',
  timestamps: true,
  underscored: true,
});

const SessionCategory = sequelize.define('SessionCategory', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  academicSessionId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  color: {
    type: DataTypes.STRING,
    defaultValue: '#3B82F6',
  },
}, {
  tableName: 'session_categories',
  timestamps: true,
  underscored: true,
});

const StudentSessionCategory = sequelize.define('StudentSessionCategory', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  studentSessionId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  sessionCategoryId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  assignedBy: {
    type: DataTypes.UUID,
    allowNull: false,
  },
}, {
  tableName: 'student_session_categories',
  timestamps: true,
  underscored: true,
});

// Associations
Role.hasMany(UserRole);
UserRole.belongsTo(Role);

User.hasMany(UserRole);
UserRole.belongsTo(User);

User.belongsToMany(Role, { through: UserRole });
Role.belongsToMany(User, { through: UserRole });

AcademicSession.hasMany(StudentSession, { foreignKey: 'academicSessionId' });
StudentSession.belongsTo(AcademicSession, { foreignKey: 'academicSessionId' });

AcademicSession.hasMany(SessionCategory, { foreignKey: 'academicSessionId' });
SessionCategory.belongsTo(AcademicSession, { foreignKey: 'academicSessionId' });

StudentSession.hasMany(StudentSessionCategory, { foreignKey: 'studentSessionId' });
StudentSessionCategory.belongsTo(StudentSession, { foreignKey: 'studentSessionId' });

SessionCategory.hasMany(StudentSessionCategory, { foreignKey: 'sessionCategoryId' });
StudentSessionCategory.belongsTo(SessionCategory, { foreignKey: 'sessionCategoryId' });

User.hasMany(StudentSessionCategory, { foreignKey: 'assignedBy' });
StudentSessionCategory.belongsTo(User, { foreignKey: 'assignedBy', as: 'AssignedByUser' });

User.hasMany(StudentSession);
StudentSession.belongsTo(User, { as: 'Student', foreignKey: 'userId' });

User.hasOne(StudentProfile, { foreignKey: 'userId', onDelete: 'CASCADE' });
StudentProfile.belongsTo(User, { foreignKey: 'userId' });

// Assessment Models
const Assessment = sequelize.define('Assessment', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  title: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
  },
  type: {
    type: DataTypes.ENUM('AUTO_GRADE', 'MANUAL'),
    defaultValue: 'MANUAL',
  },
  status: {
    type: DataTypes.ENUM('DRAFT', 'PUBLISHED', 'CLOSED'),
    defaultValue: 'DRAFT',
  },
  assignmentScope: {
    type: DataTypes.ENUM('ALL_STUDENTS', 'CATEGORY', 'SPECIFIC_STUDENT'),
    allowNull: false,
  },
  academicSessionId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  // When an admin/HOD/PC distributes an assessment to a faculty member, the
  // faculty becomes createdBy (they own the copy — assigning students, grading),
  // and designedBy points to the person who authored the assessment. NULL for
  // regular self-created assessments.
  designedBy: {
    type: DataTypes.UUID,
    allowNull: true,
  },
  // Points back at the master this row was cloned from during distribution.
  // NULL for master / non-distributed assessments.
  sourceAssessmentId: {
    type: DataTypes.UUID,
    allowNull: true,
  },
  deadline: {
    type: DataTypes.DATE,
  },
  totalPoints: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
}, {
  tableName: 'assessments',
  timestamps: true,
  underscored: true,
});

const AssessmentQuestion = sequelize.define('AssessmentQuestion', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  assessmentId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  questionText: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  questionType: {
    type: DataTypes.ENUM('TEXT', 'MCQ', 'FILE'),
    allowNull: false,
  },
  pointsValue: {
    type: DataTypes.INTEGER,
    defaultValue: 1,
  },
  orderIndex: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  // For MCQ: { options: ['A', 'B', 'C', 'D'], correctAnswers: [0, 1], multipleCorrect: true }
  metadata: {
    type: DataTypes.JSON,
    defaultValue: {},
  },
}, {
  tableName: 'assessment_questions',
  timestamps: true,
  underscored: true,
});

const AssessmentAssignment = sequelize.define('AssessmentAssignment', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  assessmentId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  studentSessionId: {
    type: DataTypes.UUID,
  },
  categoryId: {
    type: DataTypes.UUID,
  },
  // For distributed assessments, tracks which faculty picked this student.
  // NULL means the assessment creator (designer) added it.
  assignedBy: {
    type: DataTypes.UUID,
    allowNull: true,
  },
  assignedAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
}, {
  tableName: 'assessment_assignments',
  timestamps: true,
  underscored: true,
});

// Which faculty a designed assessment has been distributed to. The assessment
// itself stays as one row (single set of questions + rubric); each faculty
// picks their own students through AssessmentAssignment.assignedBy.
const AssessmentDistribution = sequelize.define('AssessmentDistribution', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  assessmentId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  facultyId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  addedBy: {
    type: DataTypes.UUID,
    allowNull: false,
  },
}, {
  tableName: 'assessment_distributions',
  timestamps: true,
  underscored: true,
  indexes: [
    { unique: true, fields: ['assessment_id', 'faculty_id'], name: 'ad_assessment_faculty_unique' },
  ],
});

const AssessmentSubmission = sequelize.define('AssessmentSubmission', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  assessmentId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  studentSessionId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  status: {
    type: DataTypes.ENUM('IN_PROGRESS', 'SUBMITTED', 'GRADED'),
    defaultValue: 'IN_PROGRESS',
  },
  totalScore: {
    type: DataTypes.DECIMAL(5, 2),
  },
  gradedBy: {
    type: DataTypes.UUID,
  },
  gradedAt: {
    type: DataTypes.DATE,
  },
  submittedAt: {
    type: DataTypes.DATE,
  },
  rubricId: {
    type: DataTypes.UUID,
    allowNull: true, // Allow null for assessments graded without rubric
  },
}, {
  tableName: 'assessment_submissions',
  timestamps: true,
  underscored: true,
});

const AssessmentResponse = sequelize.define('AssessmentResponse', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  submissionId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  questionId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  response: {
    type: DataTypes.TEXT,
  },
  score: {
    type: DataTypes.DECIMAL(5, 2),
  },
  isCorrect: {
    type: DataTypes.BOOLEAN,
  },
  feedback: {
    type: DataTypes.TEXT,
  },
  fileUrl: {
    type: DataTypes.STRING,
  },
}, {
  tableName: 'assessment_responses',
  timestamps: true,
  underscored: true,
});

// Assessment Associations
Assessment.belongsTo(AcademicSession, { foreignKey: 'academicSessionId' });
AcademicSession.hasMany(Assessment, { foreignKey: 'academicSessionId' });

Assessment.belongsTo(User, { foreignKey: 'createdBy', as: 'Creator' });
User.hasMany(Assessment, { foreignKey: 'createdBy' });

Assessment.belongsTo(User, { foreignKey: 'designedBy', as: 'Designer' });
User.hasMany(Assessment, { foreignKey: 'designedBy', as: 'DesignedAssessments' });

Assessment.hasMany(AssessmentQuestion, { foreignKey: 'assessmentId', onDelete: 'CASCADE' });
AssessmentQuestion.belongsTo(Assessment, { foreignKey: 'assessmentId' });

Assessment.hasMany(AssessmentAssignment, { foreignKey: 'assessmentId', onDelete: 'CASCADE' });
AssessmentAssignment.belongsTo(Assessment, { foreignKey: 'assessmentId' });

AssessmentAssignment.belongsTo(StudentSession, { foreignKey: 'studentSessionId' });
StudentSession.hasMany(AssessmentAssignment, { foreignKey: 'studentSessionId' });

AssessmentAssignment.belongsTo(SessionCategory, { foreignKey: 'categoryId' });
SessionCategory.hasMany(AssessmentAssignment, { foreignKey: 'categoryId' });

AssessmentAssignment.belongsTo(User, { foreignKey: 'assignedBy', as: 'AssignedByUser' });

Assessment.hasMany(AssessmentDistribution, { foreignKey: 'assessmentId', as: 'Distributions', onDelete: 'CASCADE' });
AssessmentDistribution.belongsTo(Assessment, { foreignKey: 'assessmentId' });
AssessmentDistribution.belongsTo(User, { foreignKey: 'facultyId', as: 'Faculty' });
AssessmentDistribution.belongsTo(User, { foreignKey: 'addedBy', as: 'AddedByUser' });

Assessment.hasMany(AssessmentSubmission, { foreignKey: 'assessmentId', onDelete: 'CASCADE' });
AssessmentSubmission.belongsTo(Assessment, { foreignKey: 'assessmentId' });

AssessmentSubmission.belongsTo(StudentSession, { foreignKey: 'studentSessionId' });
StudentSession.hasMany(AssessmentSubmission, { foreignKey: 'studentSessionId' });

AssessmentSubmission.belongsTo(User, { foreignKey: 'gradedBy', as: 'GradedByUser' });
User.hasMany(AssessmentSubmission, { foreignKey: 'gradedBy' });

AssessmentSubmission.hasMany(AssessmentResponse, { foreignKey: 'submissionId', onDelete: 'CASCADE' });
AssessmentResponse.belongsTo(AssessmentSubmission, { foreignKey: 'submissionId' });

AssessmentResponse.belongsTo(AssessmentQuestion, { foreignKey: 'questionId', onDelete: 'CASCADE' });
AssessmentQuestion.hasMany(AssessmentResponse, { foreignKey: 'questionId', onDelete: 'CASCADE' });

// Rubric Models
const Rubric = sequelize.define('Rubric', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  assessmentId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
  },
  totalPoints: {
    type: DataTypes.DECIMAL(5, 2),
    defaultValue: 0,
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: false,
  },
}, {
  tableName: 'rubrics',
  timestamps: true,
  underscored: true,
});

const RubricCriteria = sequelize.define('RubricCriteria', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  rubricId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  questionId: {
    type: DataTypes.UUID,
    allowNull: true, // Can be null for general rubric criteria
  },
  criteriaName: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
  },
  maxPoints: {
    type: DataTypes.DECIMAL(5, 2),
    allowNull: false,
  },
  orderIndex: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
}, {
  tableName: 'rubric_criteria',
  timestamps: true,
  underscored: true,
});

const RubricScore = sequelize.define('RubricScore', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  submissionId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  rubricCriteriaId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  score: {
    type: DataTypes.DECIMAL(5, 2),
    allowNull: false,
  },
  feedback: {
    type: DataTypes.TEXT,
  },
}, {
  tableName: 'rubric_scores',
  timestamps: true,
  underscored: true,
});

// Rubric Associations
Assessment.hasMany(Rubric, { foreignKey: 'assessmentId', onDelete: 'CASCADE' });
Rubric.belongsTo(Assessment, { foreignKey: 'assessmentId' });

Rubric.belongsTo(User, { foreignKey: 'createdBy', as: 'Creator' });
User.hasMany(Rubric, { foreignKey: 'createdBy' });

Rubric.hasMany(RubricCriteria, { foreignKey: 'rubricId', onDelete: 'CASCADE' });
RubricCriteria.belongsTo(Rubric, { foreignKey: 'rubricId' });

RubricCriteria.belongsTo(AssessmentQuestion, { foreignKey: 'questionId', as: 'Question' });
AssessmentQuestion.hasMany(RubricCriteria, { foreignKey: 'questionId' });

AssessmentSubmission.hasMany(RubricScore, { foreignKey: 'submissionId', onDelete: 'CASCADE' });
RubricScore.belongsTo(AssessmentSubmission, { foreignKey: 'submissionId' });

RubricScore.belongsTo(RubricCriteria, { foreignKey: 'rubricCriteriaId' });
RubricCriteria.hasMany(RubricScore, { foreignKey: 'rubricCriteriaId', onDelete: 'CASCADE' });

// ============ MENTOR-MENTEE MODELS ============

const MentorTeam = sequelize.define('MentorTeam', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  sessionId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  facultyId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  teamName: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
  },
  status: {
    type: DataTypes.ENUM('ACTIVE', 'INACTIVE', 'ARCHIVED'),
    defaultValue: 'ACTIVE',
  },
  // Set on create — lets us scope monitoring to "teams this CHAIR_HEAD
  // created" while leaving admin/HOD able to see everything. Nullable
  // because rows that existed before this column was added won't have a
  // value; CHAIR_HEAD just won't see those legacy rows.
  createdBy: {
    type: DataTypes.UUID,
    allowNull: true,
  },
}, {
  tableName: 'mentor_teams',
  timestamps: true,
  underscored: true,
});

const MentorTeamMember = sequelize.define('MentorTeamMember', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  mentorTeamId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  studentSessionId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  joinedAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
}, {
  tableName: 'mentor_team_members',
  timestamps: true,
  underscored: true,
});

const MentorRequirement = sequelize.define('MentorRequirement', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  mentorTeamId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  title: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  dueDate: {
    type: DataTypes.DATE,
  },
  status: {
    type: DataTypes.ENUM('ACTIVE', 'CLOSED', 'ARCHIVED'),
    defaultValue: 'ACTIVE',
  },
}, {
  tableName: 'mentor_requirements',
  timestamps: true,
  underscored: true,
});

const MentorResponse = sequelize.define('MentorResponse', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  requirementId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  studentSessionId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  responseText: {
    type: DataTypes.TEXT,
  },
  fileUrl: {
    type: DataTypes.STRING,
  },
  status: {
    type: DataTypes.ENUM('SUBMITTED', 'REVIEWED'),
    defaultValue: 'SUBMITTED',
  },
  feedback: {
    type: DataTypes.TEXT,
  },
  submittedAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
}, {
  tableName: 'mentor_responses',
  timestamps: true,
  underscored: true,
});

// ============ MENTOR-MENTEE ASSOCIATIONS ============

// MentorTeam associations
MentorTeam.belongsTo(AcademicSession, { foreignKey: 'sessionId' });
AcademicSession.hasMany(MentorTeam, { foreignKey: 'sessionId', onDelete: 'CASCADE' });

MentorTeam.belongsTo(User, { foreignKey: 'facultyId', as: 'Faculty' });
User.hasMany(MentorTeam, { foreignKey: 'facultyId' });

MentorTeam.hasMany(MentorTeamMember, { foreignKey: 'mentorTeamId', onDelete: 'CASCADE' });
MentorTeamMember.belongsTo(MentorTeam, { foreignKey: 'mentorTeamId' });

// MentorTeamMember associations
MentorTeamMember.belongsTo(StudentSession, { foreignKey: 'studentSessionId' });
StudentSession.hasMany(MentorTeamMember, { foreignKey: 'studentSessionId', onDelete: 'CASCADE' });

// MentorRequirement associations
MentorRequirement.belongsTo(MentorTeam, { foreignKey: 'mentorTeamId', onDelete: 'CASCADE' });
MentorTeam.hasMany(MentorRequirement, { foreignKey: 'mentorTeamId', onDelete: 'CASCADE' });

MentorRequirement.belongsTo(User, { foreignKey: 'createdBy', as: 'CreatedBy' });
User.hasMany(MentorRequirement, { foreignKey: 'createdBy' });

// MentorResponse associations
MentorResponse.belongsTo(MentorRequirement, { foreignKey: 'requirementId', onDelete: 'CASCADE' });
MentorRequirement.hasMany(MentorResponse, { foreignKey: 'requirementId', onDelete: 'CASCADE' });

MentorResponse.belongsTo(StudentSession, { foreignKey: 'studentSessionId' });
StudentSession.hasMany(MentorResponse, { foreignKey: 'studentSessionId' });

// ============ ANNOUNCEMENT MODEL ============

const Announcement = sequelize.define('Announcement', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  title: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  content: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  type: {
    type: DataTypes.ENUM('PUBLIC', 'PRIVATE'),
    defaultValue: 'PUBLIC',
    allowNull: false,
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  fileUrl: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  fileName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  fileType: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  imageOrientation: {
    type: DataTypes.ENUM('SQUARE', 'LANDSCAPE', 'PORTRAIT'),
    allowNull: true,
  },
  status: {
    type: DataTypes.ENUM('ACTIVE', 'ARCHIVED'),
    defaultValue: 'ACTIVE',
    allowNull: false,
  },
  // Nullable so existing rows and cross-session announcements ("visible to
  // every cohort") keep working. Non-null scopes the announcement to a
  // single AcademicSession, mirroring NotificationPrompt.
  sessionId: {
    type: DataTypes.UUID,
    allowNull: true,
  },
}, {
  tableName: 'announcements',
  timestamps: true,
  underscored: true,
});

// ============ ANNOUNCEMENT ASSOCIATIONS ============

Announcement.belongsTo(User, { foreignKey: 'createdBy', as: 'Creator' });
User.hasMany(Announcement, { foreignKey: 'createdBy' });

Announcement.belongsTo(AcademicSession, { foreignKey: 'sessionId', as: 'Session' });
AcademicSession.hasMany(Announcement, { foreignKey: 'sessionId' });

// ============ SIP (INTERNSHIP) MODELS ============

const SIP = sequelize.define('SIP', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  studentSessionId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  enrollmentNo: {
    type: DataTypes.STRING,
  },
  studentName: {
    type: DataTypes.STRING,
  },
  specialization: {
    type: DataTypes.STRING,
  },
  gender: {
    type: DataTypes.ENUM('MALE', 'FEMALE', 'OTHER'),
  },
  email: {
    type: DataTypes.STRING,
  },
  phoneNo: {
    type: DataTypes.STRING,
  },
  homeTownLocation: {
    type: DataTypes.STRING,
  },
  companyName: {
    type: DataTypes.STRING,
  },
  jobRole: {
    type: DataTypes.STRING,
  },
  sipLocation: {
    type: DataTypes.STRING,
  },
  stipend: {
    type: DataTypes.DECIMAL(10, 2),
  },
  type: {
    type: DataTypes.ENUM('ON_CAMPUS', 'OFF_CAMPUS'),
  },
  corporateType: {
    type: DataTypes.ENUM('CORPORATE', 'FAMILY_BUSINESS', 'ENTREPRENEURSHIP', 'SOCIAL_INTERNSHIP', 'GOVT_PROJECTS'),
  },
  joinDate: {
    type: DataTypes.DATE,
  },
  nocDate: {
    type: DataTypes.DATE,
  },
  completionDate: {
    type: DataTypes.DATE,
  },
  durationWeeks: {
    type: DataTypes.INTEGER,
  },
  supervisorName: {
    type: DataTypes.STRING,
  },
  supervisorPhone: {
    type: DataTypes.STRING,
  },
  supervisorEmail: {
    type: DataTypes.STRING,
  },
  hrHeadName: {
    type: DataTypes.STRING,
  },
  hrPhone: {
    type: DataTypes.STRING,
  },
  hrEmail: {
    type: DataTypes.STRING,
  },
  officeAddress: {
    type: DataTypes.TEXT,
  },
  projectTitle: {
    type: DataTypes.STRING,
  },
  facultyMentorName: {
    type: DataTypes.STRING,
  },
  sipEndDate: {
    type: DataTypes.DATE,
  },
  certificateIssued: {
    type: DataTypes.STRING,
  },
  facultyFeedback: {
    type: DataTypes.STRING,
  },
  supervisorFeedback: {
    type: DataTypes.STRING,
  },
  facultyGrading: {
    type: DataTypes.DECIMAL(5, 2),
  },
  supervisorGrading: {
    type: DataTypes.DECIMAL(5, 2),
  },
  extensionWeeks: {
    type: DataTypes.INTEGER,
  },
  ppOffered: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  ppoCompensation: {
    type: DataTypes.DECIMAL(10, 2),
  },
  ppoPosition: {
    type: DataTypes.STRING,
  },
  ppoLocation: {
    type: DataTypes.STRING,
  },
  nocIssueDateExtension: {
    type: DataTypes.DATE,
  },
  // Optional No-Objection Certificate uploaded by the student (or admin).
  nocUrl: {
    type: DataTypes.STRING(1024),
    allowNull: true,
  },
  nocFileName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  nocUploadedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  status: {
    type: DataTypes.ENUM('PENDING', 'COMPLETED'),
    defaultValue: 'PENDING',
  },
}, {
  tableName: 'sips',
  timestamps: true,
  underscored: true,
});

const SIPWeeklyUpdate = sequelize.define('SIPWeeklyUpdate', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  sipId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  weekStartDate: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  weekEndDate: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  statusText: {
    type: DataTypes.TEXT,
  },
  submitted: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  submittedAt: {
    type: DataTypes.DATE,
  },
}, {
  tableName: 'sip_weekly_updates',
  timestamps: true,
  underscored: true,
});

const SIPRequirement = sequelize.define('SIPRequirement', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  sessionId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  title: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
  },
  companyName: {
    type: DataTypes.STRING,
  },
  jobRole: {
    type: DataTypes.STRING,
  },
  location: {
    type: DataTypes.STRING,
  },
  stipend: {
    type: DataTypes.DECIMAL(10, 2),
  },
  requirements: {
    type: DataTypes.JSON,
    defaultValue: [],
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  type: {
    type: DataTypes.ENUM('ON_CAMPUS', 'OFF_CAMPUS', 'CORPORATE', 'FAMILY_BUSINESS', 'ENTREPRENEURSHIP', 'SOCIAL_INTERNSHIP', 'GOVT_PROJECTS'),
  },
}, {
  tableName: 'sip_requirements',
  timestamps: true,
  underscored: true,
});

const SIPQuestion = sequelize.define('SIPQuestion', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  sessionId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  question: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: false,
  },
}, {
  tableName: 'sip_questions',
  timestamps: true,
  underscored: true,
});

const SIPQuestionAnswer = sequelize.define('SIPQuestionAnswer', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  questionId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  sipId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  answerText: {
    type: DataTypes.TEXT,
  },
  answerDocument: {
    type: DataTypes.STRING,
  },
  submittedAt: {
    type: DataTypes.DATE,
  },
}, {
  tableName: 'sip_question_answers',
  timestamps: true,
  underscored: true,
});

// ============ EXAMS (hidden /exams sub-portal) ============
// Courses with a question bank. Admins create courses and assign staff;
// assigned staff add course outcomes and questions; admins generate papers.
const ExamCourse = sequelize.define('ExamCourse', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  title: { type: DataTypes.STRING, allowNull: false },
  code: { type: DataTypes.STRING(60), allowNull: false },
  academicSessionId: { type: DataTypes.UUID, allowNull: false },
  trimester: { type: DataTypes.STRING(40), allowNull: true },
  createdBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'exam_courses',
  timestamps: true,
  underscored: true,
  indexes: [{ unique: true, fields: ['academic_session_id', 'code'] }],
});

const ExamCourseAssignee = sequelize.define('ExamCourseAssignee', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  courseId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  assignedBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'exam_course_assignees',
  timestamps: true,
  underscored: true,
  indexes: [{ unique: true, fields: ['course_id', 'user_id'] }],
});

const CourseOutcome = sequelize.define('CourseOutcome', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  courseId: { type: DataTypes.UUID, allowNull: false },
  code: { type: DataTypes.STRING(20), allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: true },
  createdBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'course_outcomes',
  timestamps: true,
  underscored: true,
  indexes: [{ unique: true, fields: ['course_id', 'code'] }],
});

const QUESTION_DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'];
const QUESTION_TYPES = ['TEN_MARK', 'TWENTY_MARK', 'CASE_STUDY'];

const ExamQuestion = sequelize.define('ExamQuestion', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  courseId: { type: DataTypes.UUID, allowNull: false },
  courseOutcomeId: { type: DataTypes.UUID, allowNull: true },
  text: { type: DataTypes.TEXT, allowNull: false },
  difficulty: { type: DataTypes.ENUM(...QUESTION_DIFFICULTIES), allowNull: false },
  type: { type: DataTypes.ENUM(...QUESTION_TYPES), allowNull: false },
  createdBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'exam_questions',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['course_id'] }],
});

ExamCourse.belongsTo(AcademicSession, { foreignKey: 'academicSessionId', constraints: false });
ExamCourse.belongsTo(User, { as: 'Creator', foreignKey: 'createdBy', constraints: false });
ExamCourse.hasMany(ExamCourseAssignee, { as: 'Assignees', foreignKey: 'courseId', constraints: false });
ExamCourseAssignee.belongsTo(ExamCourse, { foreignKey: 'courseId', constraints: false });
ExamCourseAssignee.belongsTo(User, { as: 'User', foreignKey: 'userId', constraints: false });
ExamCourse.hasMany(CourseOutcome, { as: 'Outcomes', foreignKey: 'courseId', constraints: false });
CourseOutcome.belongsTo(ExamCourse, { foreignKey: 'courseId', constraints: false });
ExamCourse.hasMany(ExamQuestion, { as: 'Questions', foreignKey: 'courseId', constraints: false });
ExamQuestion.belongsTo(ExamCourse, { foreignKey: 'courseId', constraints: false });
ExamQuestion.belongsTo(CourseOutcome, { as: 'Outcome', foreignKey: 'courseOutcomeId', constraints: false });
ExamQuestion.belongsTo(User, { as: 'Author', foreignKey: 'createdBy', constraints: false });

// ============ SECTIONS ============
// Named sections inside an academic session (SEC-A, AI&DS, …). A student
// enrolment points at one section; nothing else in the app reads it.
const SessionSection = sequelize.define('SessionSection', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  academicSessionId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: true },
  createdBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'session_sections',
  timestamps: true,
  underscored: true,
  indexes: [{ unique: true, fields: ['academic_session_id', 'name'] }],
});

SessionSection.belongsTo(AcademicSession, { foreignKey: 'academicSessionId', constraints: false });
SessionSection.hasMany(StudentSession, { foreignKey: 'sectionId', constraints: false });
StudentSession.belongsTo(SessionSection, { as: 'Section', foreignKey: 'sectionId', constraints: false });

// ============ GRADING (O/A+/A/B+/B/C/P/F/AB) ============
// A faculty creates a titled grade list inside an academic session, then
// grades students on it. One grade per student per list. No FK constraints,
// so removing a session or user never deletes grade history.
const GradeSheet = sequelize.define('GradeSheet', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  title: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: true },
  academicSessionId: { type: DataTypes.UUID, allowNull: false },
  createdBy: { type: DataTypes.UUID, allowNull: false },
}, {
  tableName: 'grade_sheets',
  timestamps: true,
  underscored: true,
});

const GRADE_VALUES = ['O', 'A+', 'A', 'B+', 'B', 'C', 'P', 'F', 'AB'];

const StudentGrade = sequelize.define('StudentGrade', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  gradeSheetId: { type: DataTypes.UUID, allowNull: false },
  studentSessionId: { type: DataTypes.UUID, allowNull: false },
  grade: { type: DataTypes.ENUM(...GRADE_VALUES), allowNull: false },
  remark: { type: DataTypes.STRING, allowNull: true },
  gradedBy: { type: DataTypes.UUID, allowNull: true },
  gradedAt: { type: DataTypes.DATE, allowNull: true },
}, {
  tableName: 'student_grades',
  timestamps: true,
  underscored: true,
  indexes: [{ unique: true, fields: ['grade_sheet_id', 'student_session_id'] }],
});

GradeSheet.belongsTo(AcademicSession, { foreignKey: 'academicSessionId', constraints: false });
GradeSheet.belongsTo(User, { as: 'Creator', foreignKey: 'createdBy', constraints: false });
GradeSheet.hasMany(StudentGrade, { foreignKey: 'gradeSheetId', constraints: false });
StudentGrade.belongsTo(GradeSheet, { foreignKey: 'gradeSheetId', constraints: false });
StudentGrade.belongsTo(StudentSession, { foreignKey: 'studentSessionId', constraints: false });
StudentGrade.belongsTo(User, { as: 'Grader', foreignKey: 'gradedBy', constraints: false });

// ============ STUDENT NOC ============
// No-Objection Certificate uploaded by a student, independent of the SIP form
// (an NOC can be for something other than SIP). One current NOC per student
// per session enrollment; re-uploading replaces the file. Staff set the
// issue date from /sip-noc. No FK constraints/cascades, so deleting a session
// or user never deletes NOC records.
const StudentNOC = sequelize.define('StudentNOC', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  studentSessionId: { type: DataTypes.UUID, allowNull: true },
  nocUrl: { type: DataTypes.STRING(1024), allowNull: false },
  nocFileName: { type: DataTypes.STRING, allowNull: true },
  uploadedAt: { type: DataTypes.DATE, allowNull: false },
  issueDate: { type: DataTypes.DATEONLY, allowNull: true },
  issueDateSetBy: { type: DataTypes.UUID, allowNull: true },
  issueDateSetAt: { type: DataTypes.DATE, allowNull: true },
  // Set when the record was carried over from the old SIP-form NOC upload.
  sourceSipId: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'student_nocs',
  timestamps: true,
  underscored: true,
  indexes: [{ unique: true, fields: ['user_id', 'student_session_id'] }],
});

StudentNOC.belongsTo(User, { foreignKey: 'userId', as: 'Student', constraints: false });
StudentNOC.belongsTo(StudentSession, { foreignKey: 'studentSessionId', constraints: false });

// ============ SIP ASSOCIATIONS ============

SIP.belongsTo(StudentSession, { foreignKey: 'studentSessionId', onDelete: 'CASCADE' });
StudentSession.hasMany(SIP, { foreignKey: 'studentSessionId', onDelete: 'CASCADE' });

SIP.belongsTo(User, { foreignKey: 'createdBy', as: 'Student' });
User.hasMany(SIP, { foreignKey: 'createdBy' });

SIPWeeklyUpdate.belongsTo(SIP, { foreignKey: 'sipId', onDelete: 'CASCADE' });
SIP.hasMany(SIPWeeklyUpdate, { foreignKey: 'sipId', onDelete: 'CASCADE' });

SIPRequirement.belongsTo(AcademicSession, { foreignKey: 'sessionId', onDelete: 'CASCADE' });
AcademicSession.hasMany(SIPRequirement, { foreignKey: 'sessionId', onDelete: 'CASCADE' });

SIPRequirement.belongsTo(User, { foreignKey: 'createdBy', as: 'Creator' });
User.hasMany(SIPRequirement, { foreignKey: 'createdBy' });

SIPQuestion.belongsTo(AcademicSession, { foreignKey: 'sessionId', onDelete: 'CASCADE' });
AcademicSession.hasMany(SIPQuestion, { foreignKey: 'sessionId', onDelete: 'CASCADE' });

SIPQuestion.belongsTo(User, { foreignKey: 'createdBy', as: 'Creator' });
User.hasMany(SIPQuestion, { foreignKey: 'createdBy' });

SIPQuestionAnswer.belongsTo(SIPQuestion, { foreignKey: 'questionId', onDelete: 'CASCADE' });
SIPQuestion.hasMany(SIPQuestionAnswer, { foreignKey: 'questionId', onDelete: 'CASCADE' });

SIPQuestionAnswer.belongsTo(SIP, { foreignKey: 'sipId', onDelete: 'CASCADE' });
SIP.hasMany(SIPQuestionAnswer, { foreignKey: 'sipId', onDelete: 'CASCADE' });

// ============ SHARE LINK MODEL ============
// One row per admin-created public profile share. The token is the
// URL-safe identifier used in /share/profile/<token>. Multiple links can
// exist for the same student (e.g. one per recruiter), each with its own
// `sections` filter so the admin controls what the public page shows.

const ShareLink = sequelize.define('ShareLink', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  token: {
    type: DataTypes.STRING(64),
    allowNull: false,
    unique: true,
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  label: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  // JSON array of section keys to expose. null = all sections.
  sections: {
    type: DataTypes.JSON,
    allowNull: true,
    defaultValue: null,
    get() {
      const raw = this.getDataValue('sections');
      if (raw == null) return null;
      if (typeof raw === 'string') {
        try { return JSON.parse(raw); } catch { return null; }
      }
      return Array.isArray(raw) ? raw : null;
    },
  },
  status: {
    type: DataTypes.ENUM('ACTIVE', 'REVOKED'),
    defaultValue: 'ACTIVE',
    allowNull: false,
  },
  expiresAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  // Nullable so legacy links keep working (they resolve to the student's
  // latest enrolment). New links pin a specific StudentSession so the
  // public page doesn't silently change cohorts.
  studentSessionId: {
    type: DataTypes.UUID,
    allowNull: true,
  },
}, {
  tableName: 'share_links',
  timestamps: true,
  underscored: true,
});

// Associations
ShareLink.belongsTo(User, { foreignKey: 'userId', as: 'Student' });
User.hasMany(ShareLink, { foreignKey: 'userId', as: 'ProfileShareLinks' });
ShareLink.belongsTo(User, { foreignKey: 'createdBy', as: 'Creator' });
ShareLink.belongsTo(StudentSession, { foreignKey: 'studentSessionId', as: 'StudentSession' });

// ============ FACULTY TASK MODELS ============
// Admin assigns a task to a faculty (or HOD / mentor / coordinator / trainer).
// The assignee can mark it done and optionally attach a supporting document.
// Admins can also write private notes about a faculty (faculty_notes).

const FacultyTask = sequelize.define('FacultyTask', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  assigneeId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  assignedBy: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  title: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  deadline: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  status: {
    type: DataTypes.ENUM('PENDING', 'COMPLETED'),
    defaultValue: 'PENDING',
    allowNull: false,
  },
  completedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  documentUrl: {
    type: DataTypes.STRING(1024),
    allowNull: true,
  },
  documentName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  documentMime: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  priority: {
    type: DataTypes.ENUM('LOW', 'MEDIUM', 'HIGH', 'URGENT'),
    defaultValue: 'MEDIUM',
    allowNull: false,
  },
  adminRemark: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  remarkedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  remarkedBy: {
    type: DataTypes.UUID,
    allowNull: true,
  },
  // Assigner-side sign-off on a completed task. Positive contributions
  // to the accuracy score (on-time +5, ≤1d-late +1) only apply once
  // approvedAt is set; negative time-based deltas apply regardless.
  approvedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  approvedBy: {
    type: DataTypes.UUID,
    allowNull: true,
  },
  // Additional supporting documents the assignee can attach after
  // submission. MariaDB stores JSON as LONGTEXT, so match the
  // codebase pattern for JSON fields: parse a string, coerce
  // non-arrays to [].
  extraDocuments: {
    type: DataTypes.JSON,
    allowNull: true,
    defaultValue: [],
    get() {
      const raw = this.getDataValue('extraDocuments');
      if (typeof raw === 'string') {
        try { return JSON.parse(raw); } catch (e) { return []; }
      }
      return Array.isArray(raw) ? raw : [];
    },
  },
  // groupTaskId links sibling rows that came from the same admin action.
  // For INDIVIDUAL/COPY mode: NULL (rows independent).
  // For SHARED mode: same UUID across all siblings, AND sharedCompletion=true.
  groupTaskId: {
    type: DataTypes.UUID,
    allowNull: true,
  },
  sharedCompletion: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    allowNull: false,
  },
  // Set true on completion when completedAt > deadline. Lets the UI flag
  // "submitted late" without a re-compute on every render.
  submittedLate: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
    allowNull: false,
  },
  // Deadline-extension request flow (one pending request at a time).
  // When extensionStatus is 'PENDING' the admin sees the request banner;
  // 'APPROVED' moves task.deadline -> extensionRequestedDeadline and clears
  // back to NULL so a new request can be made later; 'REJECTED' keeps the
  // record around for one display cycle then can also clear back.
  extensionStatus: {
    type: DataTypes.ENUM('PENDING', 'APPROVED', 'REJECTED'),
    allowNull: true,
  },
  extensionRequestedDeadline: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  extensionRequestReason: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  extensionRequestedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  extensionRespondedBy: {
    type: DataTypes.UUID,
    allowNull: true,
  },
  extensionRespondedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  extensionResponseReason: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
}, {
  tableName: 'faculty_tasks',
  timestamps: true,
  underscored: true,
});

FacultyTask.belongsTo(User, { foreignKey: 'assigneeId', as: 'Assignee' });
User.hasMany(FacultyTask, { foreignKey: 'assigneeId', as: 'AssignedTasks' });
FacultyTask.belongsTo(User, { foreignKey: 'assignedBy', as: 'Assigner' });
FacultyTask.belongsTo(User, { foreignKey: 'remarkedBy', as: 'Remarker' });
FacultyTask.belongsTo(User, { foreignKey: 'approvedBy', as: 'Approver' });

// ============ FACULTY GROUP MODELS ============
// An admin-curated bundle of users that can be assigned tasks together.
// When a task is assigned to a group in SHARED mode, each member gets a
// faculty_tasks row linked by group_task_id; completing one cascades to
// all siblings.

const FacultyGroup = sequelize.define('FacultyGroup', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: false,
  },
}, {
  tableName: 'faculty_groups',
  timestamps: true,
  underscored: true,
});

const FacultyGroupMember = sequelize.define('FacultyGroupMember', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  groupId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
}, {
  tableName: 'faculty_group_members',
  timestamps: true,
  underscored: true,
  indexes: [
    { unique: true, fields: ['group_id', 'user_id'] },
  ],
});

FacultyGroup.belongsTo(User, { foreignKey: 'createdBy', as: 'Creator' });
FacultyGroup.hasMany(FacultyGroupMember, { foreignKey: 'groupId', as: 'Members', onDelete: 'CASCADE' });
FacultyGroupMember.belongsTo(FacultyGroup, { foreignKey: 'groupId', as: 'Group' });
FacultyGroupMember.belongsTo(User, { foreignKey: 'userId', as: 'User' });

// Per-task discussion thread / trail. Both the assignee and admin may
// append updates; only the author (or admin) can delete their own.
const FacultyTaskUpdate = sequelize.define('FacultyTaskUpdate', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  taskId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  message: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  // System updates (extension approved/rejected, status changes) get
  // kind='SYSTEM' so the UI can render them with a different style.
  kind: {
    type: DataTypes.ENUM('USER', 'SYSTEM'),
    defaultValue: 'USER',
    allowNull: false,
  },
}, {
  tableName: 'faculty_task_updates',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['task_id', 'created_at'] }],
});

FacultyTaskUpdate.belongsTo(FacultyTask, { foreignKey: 'taskId', as: 'Task' });
FacultyTask.hasMany(FacultyTaskUpdate, { foreignKey: 'taskId', as: 'Updates', onDelete: 'CASCADE' });
FacultyTaskUpdate.belongsTo(User, { foreignKey: 'userId', as: 'Author' });
FacultyTask.belongsTo(User, { foreignKey: 'extensionRespondedBy', as: 'ExtensionResponder' });

// ============ EVENT MODEL ============
// Faculty (any assignable role) creates events; everyone authenticated can
// view; admin can reschedule/delete any; creator + admin can see the
// post-event report.
const Event = sequelize.define('Event', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  title: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: true },
  venue: { type: DataTypes.STRING, allowNull: true },
  startAt: { type: DataTypes.DATE, allowNull: false },
  endAt: { type: DataTypes.DATE, allowNull: true },
  imageUrl: { type: DataTypes.STRING(1024), allowNull: true },
  videoUrl: { type: DataTypes.STRING(1024), allowNull: true },
  // Single user-supplied URL — either an external registration link or a
  // Google Forms / Microsoft Forms URL. The UI labels it generically.
  registrationUrl: { type: DataTypes.STRING(1024), allowNull: true },
  // Post-event report (uploaded after the fact by the creator). Visible
  // ONLY to the creator and admin.
  postReportUrl: { type: DataTypes.STRING(1024), allowNull: true },
  postReportName: { type: DataTypes.STRING, allowNull: true },
  postReportMime: { type: DataTypes.STRING, allowNull: true },
  postReportUploadedAt: { type: DataTypes.DATE, allowNull: true },
  status: {
    type: DataTypes.ENUM('SCHEDULED', 'CANCELLED'),
    defaultValue: 'SCHEDULED',
    allowNull: false,
  },
  // Visibility scope for students. Default 'ALL' = every student sees
  // it. 'SPECIFIC_SESSION' restricts to students in `sessionId`.
  // 'HIDE_FROM_STUDENTS' hides the event from students entirely (staff
  // still see it — useful for staff-only meetings).
  visibility: {
    type: DataTypes.ENUM('ALL', 'SPECIFIC_SESSION', 'HIDE_FROM_STUDENTS'),
    allowNull: false,
    defaultValue: 'ALL',
  },
  // Target session for visibility=SPECIFIC_SESSION.
  sessionId: { type: DataTypes.UUID, allowNull: true },
  // Free-form tags. Stored as JSON array (MariaDB LONGTEXT under the
  // hood), so the same string/array-safe getter every other JSON field
  // in this repo uses applies.
  tags: {
    type: DataTypes.JSON,
    allowNull: true,
    defaultValue: [],
    get() {
      const raw = this.getDataValue('tags');
      if (typeof raw === 'string') {
        try { return JSON.parse(raw); } catch (e) { return []; }
      }
      return Array.isArray(raw) ? raw : [];
    },
  },
  createdBy: { type: DataTypes.UUID, allowNull: false },
}, {
  tableName: 'events',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['start_at'] }],
});

Event.belongsTo(User, { foreignKey: 'createdBy', as: 'Creator' });
User.hasMany(Event, { foreignKey: 'createdBy', as: 'CreatedEvents' });
Event.belongsTo(AcademicSession, { foreignKey: 'sessionId', as: 'Session' });
AcademicSession.hasMany(Event, { foreignKey: 'sessionId', as: 'Events' });

// Admin-set blocked dates. Stored as a DATEONLY ('YYYY-MM-DD'). Event
// create / update rejects start_at that falls on any blocked date.
const BlockedDate = sequelize.define('BlockedDate', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  date: { type: DataTypes.DATEONLY, allowNull: false, unique: true },
  reason: { type: DataTypes.STRING(500), allowNull: true },
  createdBy: { type: DataTypes.UUID, allowNull: false },
}, {
  tableName: 'blocked_dates',
  timestamps: true,
  underscored: true,
});
BlockedDate.belongsTo(User, { foreignKey: 'createdBy', as: 'Creator' });

const FacultyNote = sequelize.define('FacultyNote', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  facultyId: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: false,
  },
  note: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
}, {
  tableName: 'faculty_notes',
  timestamps: true,
  underscored: true,
});

FacultyNote.belongsTo(User, { foreignKey: 'facultyId', as: 'Faculty' });
FacultyNote.belongsTo(User, { foreignKey: 'createdBy', as: 'Creator' });

// Landing page CMS — single-row key/value store. ADMIN/HOD edit the JSON
// payload that the public landing page reads on mount.
const LandingContent = sequelize.define('LandingContent', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  contentKey: {
    type: DataTypes.STRING(64),
    allowNull: false,
    unique: true,
  },
  payload: {
    type: DataTypes.JSON,
    allowNull: false,
  },
  updatedBy: {
    type: DataTypes.UUID,
    allowNull: true,
  },
}, {
  tableName: 'landing_content',
  timestamps: true,
  underscored: true,
});


// ============ Departments ===============================================
// GESoM is the umbrella; each department (Marketing, Finance, …) has its
// own page on the public site, curated by that department's chair head.
// The singular details live on the department row; everything else is an
// entry in one of the categories below, each with its own document or
// picture.
const DEPARTMENT_CATEGORIES = [
  { key: 'faculty', label: 'Faculty' },
  { key: 'projects', label: 'Projects' },
  { key: 'students', label: 'Students' },
  { key: 'alumni', label: 'Alumni' },
  { key: 'domain_research', label: 'Domain Research' },
  { key: 'software', label: 'Software' },
  { key: 'preparedness', label: 'Preparedness' },
  { key: 'profiling', label: 'Profiling' },
  { key: 'certification', label: 'Certification' },
  { key: 'placement', label: 'Placement' },
  { key: 'sips', label: 'SIPs' },
  { key: 'live_projects', label: 'Live Projects' },
  { key: 'simulations', label: 'Simulations' },
  { key: 'foreign_collaborations', label: 'Foreign Collaborations' },
];
const DEPARTMENT_CATEGORY_KEYS = DEPARTMENT_CATEGORIES.map((c) => c.key);

const Department = sequelize.define('Department', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  // What the card on the landing page says, and what the admin manages it by.
  name: { type: DataTypes.STRING(160), allowNull: false },
  // The public address: /departments/<slug>.
  slug: { type: DataTypes.STRING(160), allowNull: false, unique: true },
  // The three things the chair head writes for their own page.
  title: { type: DataTypes.STRING(300), allowNull: true },
  description: { type: DataTypes.TEXT, allowNull: true },
  coverImageUrl: { type: DataTypes.STRING(1024), allowNull: true },
  // Who curates it. Their id is the permission — not their role — so a
  // department keeps working if the role labels are ever reshuffled.
  chairHeadId: { type: DataTypes.UUID, allowNull: true },
  // Hidden departments stay out of the public site entirely. Admin only.
  isHidden: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  position: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  createdBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'departments',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['chair_head_id'] }, { fields: ['is_hidden'] }],
});

const DepartmentEntry = sequelize.define('DepartmentEntry', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  departmentId: { type: DataTypes.UUID, allowNull: false },
  category: { type: DataTypes.STRING(64), allowNull: false },
  title: { type: DataTypes.STRING(300), allowNull: false },
  details: { type: DataTypes.TEXT, allowNull: true },
  // One attachment per entry — a picture to show, or a document to open.
  fileUrl: { type: DataTypes.STRING(1024), allowNull: true },
  fileName: { type: DataTypes.STRING(255), allowNull: true },
  fileKind: { type: DataTypes.STRING(16), allowNull: true }, // 'image' | 'document'
  // Somewhere else to send the reader: a paper, a repository, a company.
  linkUrl: { type: DataTypes.STRING(1024), allowNull: true },
  // Hidden entries stay on the curator's screen but off the public page,
  // which is how a half-finished row waits without being published.
  isHidden: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  position: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  createdBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'department_entries',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['department_id', 'category'] }],
});

Department.belongsTo(User, { foreignKey: 'chairHeadId', as: 'ChairHead', constraints: false });
Department.hasMany(DepartmentEntry, { foreignKey: 'departmentId', as: 'Entries', onDelete: 'CASCADE' });
DepartmentEntry.belongsTo(Department, { foreignKey: 'departmentId' });
DepartmentEntry.belongsTo(User, { foreignKey: 'createdBy', as: 'Creator', constraints: false });

// ============ Classes / Sections =========================================
// A class/section lives inside an academic session. One coordinator
// (faculty/chair-head/placement coordinator/coordinator), up to 4 CRs
// (students), and one attendance row per class per date.

const Class = sequelize.define('Class', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  sessionId: { type: DataTypes.UUID, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: true },
  coordinatorId: { type: DataTypes.UUID, allowNull: false },
  createdBy: { type: DataTypes.UUID, allowNull: true },
  // Total number of students in the class. Used to auto-derive the absent
  // count on attendance (absent = totalStrength - present).
  totalStrength: { type: DataTypes.INTEGER, allowNull: true },
  // Students in the class holding an NOC (e.g. on SIP). Pre-fills the Leave
  // count when a CR punches attendance; the CR can still adjust it.
  nocCount: { type: DataTypes.INTEGER, allowNull: true },
  status: {
    type: DataTypes.ENUM('ACTIVE', 'ARCHIVED'),
    defaultValue: 'ACTIVE',
    allowNull: false,
  },
}, {
  tableName: 'classes',
  timestamps: true,
  underscored: true,
  indexes: [{ unique: true, fields: ['session_id', 'name'] }],
});

const ClassRepresentative = sequelize.define('ClassRepresentative', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  classId: { type: DataTypes.UUID, allowNull: false },
  studentId: { type: DataTypes.UUID, allowNull: false },
}, {
  tableName: 'class_representatives',
  timestamps: true,
  underscored: true,
  indexes: [{ unique: true, fields: ['class_id', 'student_id'] }],
});

const ClassAttendance = sequelize.define('ClassAttendance', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  classId: { type: DataTypes.UUID, allowNull: false },
  date: { type: DataTypes.DATEONLY, allowNull: false },
  presentCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  // Auto-derived from the class total strength (totalStrength - present),
  // clamped at 0. Stored per row so history is stable if strength changes.
  absentCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  bunkedCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  leaveCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  // Optional student-entered class timing / period (e.g. "10:00–11:00" or
  // "Period 1"). Empty string means an untimed daily entry (legacy behaviour).
  classTiming: { type: DataTypes.STRING(100), allowNull: false, defaultValue: '' },
  // Optional free-text note the CR can add alongside a punch.
  additionalInfo: { type: DataTypes.TEXT, allowNull: true },
  submittedBy: { type: DataTypes.UUID, allowNull: false },
  submittedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  // Coordinator-only field. Response strips this out for non-admin/HOD
  // viewers (per product spec).
  actionTakenReport: { type: DataTypes.TEXT, allowNull: true },
  atrAt: { type: DataTypes.DATE, allowNull: true },
  atrBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'class_attendance',
  timestamps: true,
  underscored: true,
  // Uniqueness is (class_id, date, class_timing): one entry per class, per
  // date, per class timing (legacy untimed rows use class_timing = ''). This
  // index is created/managed by the inline migration in index.js rather than
  // declared here — sync() runs before that migration and would otherwise try
  // to add the index before the class_timing column exists.
});

Class.belongsTo(AcademicSession, { foreignKey: 'sessionId', as: 'Session' });
AcademicSession.hasMany(Class, { foreignKey: 'sessionId', onDelete: 'CASCADE' });
Class.belongsTo(User, { foreignKey: 'coordinatorId', as: 'Coordinator' });
User.hasMany(Class, { foreignKey: 'coordinatorId', as: 'CoordinatedClasses' });

Class.hasMany(ClassRepresentative, { foreignKey: 'classId', as: 'Representatives', onDelete: 'CASCADE' });
ClassRepresentative.belongsTo(Class, { foreignKey: 'classId' });
ClassRepresentative.belongsTo(User, { foreignKey: 'studentId', as: 'Student' });
User.hasMany(ClassRepresentative, { foreignKey: 'studentId', as: 'CRAssignments' });

Class.hasMany(ClassAttendance, { foreignKey: 'classId', as: 'Attendance', onDelete: 'CASCADE' });
ClassAttendance.belongsTo(Class, { foreignKey: 'classId' });
ClassAttendance.belongsTo(User, { foreignKey: 'submittedBy', as: 'Submitter' });
ClassAttendance.belongsTo(User, { foreignKey: 'atrBy', as: 'ATRAuthor' });

// ── Certifications ──────────────────────────────────────────────
// A Certification is a reusable template: a base image plus positioned
// dynamic fields. Assigning it to students issues CertificateAssignments.
const Certification = sequelize.define('Certification', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  title: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: true },
  templateImageUrl: { type: DataTypes.STRING(1024), allowNull: true },
  templateWidth: { type: DataTypes.INTEGER, allowNull: true },
  templateHeight: { type: DataTypes.INTEGER, allowNull: true },
  // Array of field definitions: { id, type, label, value, xPct, yPct,
  // fontPct, color, fontFamily, bold, align }. type ∈ STUDENT_NAME |
  // REGISTRATION_NUMBER | EMAIL | ISSUE_DATE | CERTIFICATE_ID | CUSTOM_TEXT.
  fields: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
  status: { type: DataTypes.ENUM('DRAFT', 'ACTIVE'), allowNull: false, defaultValue: 'DRAFT' },
  createdBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'certifications',
  timestamps: true,
  underscored: true,
});

// One issued certificate: a Certification granted to a student, with the
// field values snapshotted at issue time so the certificate is stable even
// if the student's details or the template later change.
const CertificateAssignment = sequelize.define('CertificateAssignment', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  certificationId: { type: DataTypes.UUID, allowNull: false },
  studentId: { type: DataTypes.UUID, allowNull: false },
  certificateNumber: { type: DataTypes.STRING(64), allowNull: false, unique: true },
  // Snapshot: { [fieldId]: resolvedValue }.
  fieldValues: { type: DataTypes.JSON, allowNull: false, defaultValue: {} },
  // A certificate a faculty member grants starts PENDING and is invisible to
  // the student until an admin/HOD/coordinator approves it. Staff who can
  // approve issue straight to ISSUED.
  status: {
    type: DataTypes.ENUM('PENDING', 'ISSUED', 'REVOKED', 'REJECTED'),
    allowNull: false,
    defaultValue: 'ISSUED',
  },
  issuedBy: { type: DataTypes.UUID, allowNull: true },
  issuedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  approvedBy: { type: DataTypes.UUID, allowNull: true },
  approvedAt: { type: DataTypes.DATE, allowNull: true },
  decisionNote: { type: DataTypes.TEXT, allowNull: true },
  // Groups the rows created by one submission, so a whole batch can be
  // approved or rejected together.
  batchId: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'certificate_assignments',
  timestamps: true,
  underscored: true,
  indexes: [{ unique: true, fields: ['certification_id', 'student_id'] }],
});

Certification.belongsTo(User, { foreignKey: 'createdBy', as: 'Creator' });
Certification.hasMany(CertificateAssignment, { foreignKey: 'certificationId', as: 'Assignments', onDelete: 'CASCADE' });
CertificateAssignment.belongsTo(Certification, { foreignKey: 'certificationId', as: 'Certification' });
CertificateAssignment.belongsTo(User, { foreignKey: 'studentId', as: 'Student' });
CertificateAssignment.belongsTo(User, { foreignKey: 'issuedBy', as: 'IssuedByUser' });
CertificateAssignment.belongsTo(User, { foreignKey: 'approvedBy', as: 'ApprovedByUser', constraints: false });

// Faculty weekly schedule (Mon–Sat, 8:00–18:00). Non-student roles place
// work-blocks on a 15-min grid. startMinutes/endMinutes are minutes since
// midnight; dayOfWeek 1..6 = Mon..Sat.
const WorkBlock = sequelize.define('WorkBlock', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  dayOfWeek: { type: DataTypes.INTEGER, allowNull: false },
  startMinutes: { type: DataTypes.INTEGER, allowNull: false },
  endMinutes: { type: DataTypes.INTEGER, allowNull: false },
  blockType: {
    type: DataTypes.ENUM('ACADEMIC', 'ADMINISTRATIVE', 'RESEARCH', 'MENTOR_MENTEE', 'LUNCH', 'CUSTOM'),
    allowNull: false,
  },
  title: { type: DataTypes.STRING(255), allowNull: false, defaultValue: '' },
  details: { type: DataTypes.TEXT, allowNull: true },
  customLabel: { type: DataTypes.STRING(120), allowNull: true },
}, {
  tableName: 'work_blocks',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['user_id', 'day_of_week'] }],
});

WorkBlock.belongsTo(User, { foreignKey: 'userId', as: 'Owner' });
User.hasMany(WorkBlock, { foreignKey: 'userId', as: 'WorkBlocks', onDelete: 'CASCADE' });

// Extra achievements shown next to the weekly schedule. Free-form
// title/description; optional category + achievedOn date.
const FacultyAchievement = sequelize.define('FacultyAchievement', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  title: { type: DataTypes.STRING(255), allowNull: false },
  category: { type: DataTypes.STRING(120), allowNull: true },
  description: { type: DataTypes.TEXT, allowNull: true },
  achievedOn: { type: DataTypes.DATEONLY, allowNull: true },
}, {
  tableName: 'faculty_achievements',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['user_id'] }],
});

// Photos/videos attached to a contribution. Kept in its own table so files
// can be added and removed one at a time. No FK constraints — the controller
// cleans up, and losing a user never silently deletes media rows.
const FacultyAchievementMedia = sequelize.define('FacultyAchievementMedia', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  achievementId: { type: DataTypes.UUID, allowNull: false },
  url: { type: DataTypes.STRING(1024), allowNull: false },
  fileName: { type: DataTypes.STRING, allowNull: true },
  mimeType: { type: DataTypes.STRING, allowNull: true },
  kind: { type: DataTypes.ENUM('IMAGE', 'VIDEO'), allowNull: false },
  sizeBytes: { type: DataTypes.BIGINT, allowNull: true },
  uploadedBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'faculty_achievement_media',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['achievement_id'] }],
});

FacultyAchievement.hasMany(FacultyAchievementMedia, { foreignKey: 'achievementId', as: 'Media', constraints: false });
FacultyAchievementMedia.belongsTo(FacultyAchievement, { foreignKey: 'achievementId', constraints: false });

FacultyAchievement.belongsTo(User, { foreignKey: 'userId', as: 'Owner' });
User.hasMany(FacultyAchievement, { foreignKey: 'userId', as: 'Achievements', onDelete: 'CASCADE' });

// Mentor <-> mentee feedback thread. Each row is one chat message.
// The "thread" is defined implicitly by the (mentorUserId, studentUserId)
// pair — since a student can have multiple mentors, feedback stays
// scoped to a single mentor-mentee relationship.
const MentorFeedbackMessage = sequelize.define('MentorFeedbackMessage', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  mentorUserId: { type: DataTypes.UUID, allowNull: false },
  studentUserId: { type: DataTypes.UUID, allowNull: false },
  authorUserId: { type: DataTypes.UUID, allowNull: false },
  body: { type: DataTypes.TEXT, allowNull: false },
  // Nullable so historical rows keep working. New rows carry the session in
  // which the mentor-student pair is currently active, so re-enrolling a
  // student under the same mentor gives a fresh thread per session.
  sessionId: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'mentor_feedback_messages',
  timestamps: true,
  underscored: true,
  indexes: [
    { name: 'mfm_pair_created', fields: ['mentor_user_id', 'student_user_id', 'created_at'] },
    { name: 'mfm_student', fields: ['student_user_id'] },
  ],
});

MentorFeedbackMessage.belongsTo(User, { foreignKey: 'mentorUserId', as: 'Mentor' });
MentorFeedbackMessage.belongsTo(User, { foreignKey: 'studentUserId', as: 'Student' });
MentorFeedbackMessage.belongsTo(User, { foreignKey: 'authorUserId', as: 'Author' });
MentorFeedbackMessage.belongsTo(AcademicSession, { foreignKey: 'sessionId', as: 'Session' });

// Actionable notifications for students — a "notification prompt" is a
// message that requires either an acknowledgement (ACK) or a short
// written answer (TEXT) from every student in a chosen session. Admin
// can track who has / hasn't responded.
const NotificationPrompt = sequelize.define('NotificationPrompt', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  sessionId: { type: DataTypes.UUID, allowNull: true }, // null = every session
  title: { type: DataTypes.STRING(255), allowNull: false },
  body: { type: DataTypes.TEXT, allowNull: true },
  promptType: {
    type: DataTypes.ENUM('ACK', 'TEXT', 'CHOICE', 'FILE'),
    allowNull: false,
    defaultValue: 'ACK',
  },
  // Optional attachment (form to fill, guidelines, etc.) that any
  // notification can carry — surfaces as a download link for students.
  attachmentUrl: { type: DataTypes.STRING(1024), allowNull: true },
  attachmentName: { type: DataTypes.STRING(255), allowNull: true },
  attachmentMime: { type: DataTypes.STRING(120), allowNull: true },
  // For CHOICE type: array of option strings. Stored as JSON.
  options: {
    type: DataTypes.JSON,
    allowNull: true,
    get() {
      const raw = this.getDataValue('options');
      if (typeof raw === 'string') {
        try { return JSON.parse(raw); } catch (e) { return []; }
      }
      return Array.isArray(raw) ? raw : [];
    },
  },
  deadline: { type: DataTypes.DATE, allowNull: true },
  status: {
    type: DataTypes.ENUM('ACTIVE', 'ARCHIVED'),
    allowNull: false,
    defaultValue: 'ACTIVE',
  },
  createdBy: { type: DataTypes.UUID, allowNull: false },
}, {
  tableName: 'notification_prompts',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['session_id'] }, { fields: ['status'] }],
});

const NotificationPromptResponse = sequelize.define('NotificationPromptResponse', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  promptId: { type: DataTypes.UUID, allowNull: false },
  studentUserId: { type: DataTypes.UUID, allowNull: false },
  responseText: { type: DataTypes.TEXT, allowNull: true },
  responseChoice: { type: DataTypes.STRING(255), allowNull: true },
  responseFileUrl: { type: DataTypes.STRING(1024), allowNull: true },
  responseFileName: { type: DataTypes.STRING(255), allowNull: true },
  responseFileMime: { type: DataTypes.STRING(120), allowNull: true },
  respondedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
}, {
  tableName: 'notification_prompt_responses',
  timestamps: true,
  underscored: true,
  indexes: [
    { unique: true, name: 'npr_prompt_student', fields: ['prompt_id', 'student_user_id'] },
    { fields: ['student_user_id'] },
  ],
});

NotificationPrompt.belongsTo(User, { foreignKey: 'createdBy', as: 'Creator' });
NotificationPrompt.belongsTo(AcademicSession, { foreignKey: 'sessionId', as: 'Session' });
NotificationPrompt.hasMany(NotificationPromptResponse, {
  foreignKey: 'promptId', as: 'Responses', onDelete: 'CASCADE',
});
NotificationPromptResponse.belongsTo(NotificationPrompt, { foreignKey: 'promptId' });
NotificationPromptResponse.belongsTo(User, { foreignKey: 'studentUserId', as: 'Student' });

// ── Roadmap ─────────────────────────────────────────────────────
// A student answers a few questions to set one goal for their programme.
// It is only drawn on their timeline once a member of staff approves it.
// The questions the goal orb asks. A question carrying `showIf` is only
// asked when an earlier choice went a particular way, so a student heading
// into the family business is never asked which company they are targeting.
// `target`, `goal`, `why`, `first_step` and `measure` keep the ids they had
// before branching existed, so answers already given stay where they were.
// Question kinds the goal orb understands.
//   heading  — not a question: a title over the questions that follow it
//   text / textarea / choice — one answer, held as a string
//   number   — one whole number, held as a string
//   numbers / ratings / months / fields — one answer per line in `options`,
//              held as an object keyed by that line: a count, a 1-to-N
//              rating, a YYYY-MM month, or a short piece of text
//   table    — `options` are the rows and `columns` the blanks in each row;
//              held as an object keyed "row — column"
// A line that ends "(optional)" or "(if applicable)" may be left blank even
// when the question is required. `allowOther` adds an "Other" the student
// words themselves: a choice becomes "Other: …", a per-line question gains
// one "Other: …" line.
const GOAL_QUESTION_TYPES = ['text', 'textarea', 'choice', 'heading', 'number', 'numbers', 'ratings', 'months', 'fields', 'table'];
const GOAL_GRID_TYPES = ['numbers', 'ratings', 'months', 'fields', 'table'];
const GOAL_COLUMN_KINDS = ['text', 'number', 'date', 'month'];
const goalLineOptional = (line) => /\((optional|if applicable)\)\s*$/i.test(String(line || ''));
const goalCellKey = (row, column) => `${row} — ${column}`;

const J = { questionId: 'track', values: ['Jobs'] };
const B = { questionId: 'track', values: ['Family business or startup'] };
const H = { questionId: 'track', values: ['Higher education'] };

const GOAL_QUESTIONS = [
  // ── Part A — everyone ──
  // Name, enrolment, section and email are not asked: the portal already
  // knows who is answering and shows it on every staff view of the goal.
  { id: 'h_about', label: 'About you', type: 'heading' },
  {
    id: 'specialisation',
    label: 'Which specialisation (major) are you taking?',
    type: 'choice',
    options: ['Finance', 'Marketing', 'HR', 'Business Analytics', 'LSCM', 'AI & DS', 'AAM', 'HA'],
    required: true,
  },
  { id: 'ug_degree', label: 'Your undergraduate degree and stream', type: 'text', required: true },
  { id: 'work_experience', label: 'Work experience, in months', help: 'Enter 0 if you have none.', type: 'number', required: true },
  {
    id: 'track',
    label: 'After completing the MBA, what is your primary goal?',
    type: 'choice',
    options: ['Jobs', 'Family business or startup', 'Higher education'],
    required: true,
  },
  { id: 'why', label: 'In one or two lines, what made you choose this track?', type: 'textarea', required: true },

  // ── Part B, Track 1 — Jobs ──
  { id: 'h_job_specific', label: 'Specific', help: 'What exactly are you aiming for?', type: 'heading', showIf: J },
  { id: 'target', label: 'Which job role do you want in your first placement?', type: 'text', required: true, showIf: J },
  { id: 'job_sector', label: 'Which sector do you prefer? Up to two.', type: 'text', required: true, showIf: J },
  { id: 'job_companies', label: 'Name three companies you would most like to join.', type: 'text', required: true, showIf: J },
  {
    id: 'job_location',
    label: 'Preferred job location',
    type: 'choice',
    options: ['Dehradun / Uttarakhand', 'Delhi NCR', 'Any metro city', 'Anywhere in India', 'Abroad'],
    required: true,
    showIf: J,
  },
  { id: 'measure', label: 'Measurable', help: 'How will you know you have succeeded?', type: 'heading', showIf: J },
  {
    id: 'job_ctc',
    label: 'What annual salary (CTC) are you targeting?',
    type: 'choice',
    options: ['Below ₹4 lakh', '₹4–6 lakh', '₹6–8 lakh', '₹8–12 lakh', 'Above ₹12 lakh'],
    required: true,
    showIf: J,
  },
  {
    id: 'job_milestones',
    label: 'How many of these will you complete before final placements?',
    help: 'Put a number against each. 0 is a fair answer.',
    type: 'numbers',
    options: [
      'Industry certifications',
      'Live projects or internships',
      'Mock interviews and group discussions',
      'Company applications submitted',
      'New LinkedIn connections with industry professionals',
    ],
    required: true,
    showIf: J,
  },
  { id: 'job_achievable', label: 'Achievable', help: 'Is it realistic for you?', type: 'heading', showIf: J },
  {
    id: 'job_skills',
    label: 'Rate yourself on the skills your target role needs.',
    help: '1 is just starting out, 5 is a real strength.',
    type: 'ratings',
    scaleMax: 5,
    options: [
      'Communication and presentation',
      'Domain knowledge of your specialisation',
      'Excel and analytical tools',
      'Aptitude and reasoning',
      'Interview confidence',
    ],
    required: true,
    showIf: J,
  },
  {
    id: 'job_gap',
    label: 'Which two skill gaps will you close first, and how?',
    type: 'table',
    options: ['Skill gap 1', 'Skill gap 2'],
    columns: [{ label: 'The gap', kind: 'text' }, { label: 'How I will close it', kind: 'text' }],
    required: true,
    showIf: J,
  },
  {
    id: 'job_hours',
    label: 'How many hours a week can you give to placement preparation, apart from classes?',
    type: 'choice',
    options: ['Less than 3', '3–5', '6–10', 'More than 10'],
    required: true,
    showIf: J,
  },
  { id: 'job_relevant', label: 'Relevant', help: 'Does this fit your strengths and your long-term plan?', type: 'heading', showIf: J },
  { id: 'job_background', label: 'How does this role connect to your graduation background, interests or past experience?', type: 'textarea', required: true, showIf: J },
  { id: 'job_five_years', label: 'Where do you see yourself five years after your MBA?', type: 'text', required: true, showIf: J },
  { id: 'h_job_time', label: 'Time-bound', help: 'When will each step be done?', type: 'heading', showIf: J },
  {
    id: 'job_timeline',
    label: 'Give a month and year for each step.',
    type: 'months',
    options: [
      'CV and LinkedIn profile ready',
      'First certification completed',
      'Summer internship secured',
      'Internship completed',
      'Final placement offer received',
    ],
    allowOther: true,
    required: true,
    showIf: J,
  },

  // ── Part B, Track 2 — Family business, entrepreneurship or a startup ──
  { id: 'h_biz_specific', label: 'Specific', help: 'What exactly are you building?', type: 'heading', showIf: B },
  {
    id: 'fam_path',
    label: 'Which path describes you best?',
    type: 'choice',
    options: [
      'Joining and growing my family business',
      'Starting a new venture of my own',
      'Co-founding a startup with others',
      'Taking over a franchise or an existing business',
    ],
    required: true,
    showIf: B,
  },
  { id: 'fam_business', label: 'Describe the business in one or two lines — the product or service, and who the customer is.', type: 'textarea', required: true, showIf: B },
  {
    id: 'biz_sector',
    label: 'Industry or sector',
    type: 'choice',
    options: ['Manufacturing', 'Trading / Retail', 'Services', 'Agri / Food processing', 'Tourism / Hospitality', 'Tech / App-based', 'Green energy / Sustainability'],
    allowOther: true,
    required: true,
    showIf: B,
  },
  { id: 'fam_change', label: 'What role will you take in the family business, and what new value will you add?', help: 'For example digital marketing, a new product line, an export market, better financial control.', type: 'textarea', required: true, showIf: { questionId: 'fam_path', values: ['Joining and growing my family business'] } },
  {
    id: 'biz_location',
    label: 'Where will the business operate?',
    type: 'choice',
    options: ['Local town or city', 'State level', 'National', 'Online / pan-India', 'International'],
    required: true,
    showIf: B,
  },
  { id: 'h_biz_measure', label: 'Measurable', help: 'How will you know you have succeeded?', type: 'heading', showIf: B },
  {
    id: 'biz_numbers',
    label: 'Your target numbers for the first full year after the MBA.',
    type: 'fields',
    options: [
      'Annual revenue',
      'Count of customers',
      'Count of employees',
      'The month you reach break-even (if applicable)',
      'Growth over the current turnover (if applicable)',
    ],
    required: true,
    showIf: B,
  },
  { id: 'biz_capital', label: 'How much starting capital do you need, and where will it come from?', type: 'textarea', required: true, showIf: B },
  { id: 'h_biz_achievable', label: 'Achievable', help: 'Is it realistic for you?', type: 'heading', showIf: B },
  {
    id: 'biz_readiness',
    label: 'Rate your readiness.',
    help: '1 is just starting out, 5 is a real strength.',
    type: 'ratings',
    scaleMax: 5,
    options: [
      'Understanding of the market and customers',
      'Financial planning and costing',
      'Sales and marketing',
      'Legal, tax and compliance',
      'Team building and leadership',
    ],
    required: true,
    showIf: B,
  },
  { id: 'biz_mentors', label: 'Which mentors, contacts or resources can you count on?', help: 'Family, alumni, industry experts, an incubator.', type: 'textarea', required: true, showIf: B },
  { id: 'h_biz_relevant', label: 'Relevant', help: 'Does this fit your strengths and your long-term plan?', type: 'heading', showIf: B },
  { id: 'biz_problem', label: 'What problem does your business solve, and why are you the right person to solve it?', type: 'textarea', required: true, showIf: B },
  { id: 'fam_ready', label: 'Which MBA subjects or skills will help you most in this venture?', type: 'textarea', required: true, showIf: B },
  { id: 'h_biz_time', label: 'Time-bound', help: 'When will each step be done?', type: 'heading', showIf: B },
  {
    id: 'biz_timeline',
    label: 'Give a month and year for each step.',
    type: 'months',
    options: [
      'Idea validated with at least 20 possible customers',
      'Business plan or pitch deck ready',
      'Funding arranged',
      'Business registered, or your new role defined',
      'First sale or launch',
      'Break-even reached',
    ],
    allowOther: true,
    required: true,
    showIf: B,
  },

  // ── Part B, Track 3 — Higher education ──
  { id: 'h_he', label: 'Your plan for further study', type: 'heading', showIf: H },
  { id: 'he_domain', label: 'Which domain and subject area do you want to pursue?', type: 'textarea', required: true, showIf: H },

  // ── Part C — everyone ──
  { id: 'h_commit', label: 'Your goal and commitment', type: 'heading' },
  { id: 'goal', label: 'Write your main goal as one SMART statement.', help: 'Example: By [month, year], I will [specific outcome], measured by [number or result], by doing [key actions].', type: 'textarea', required: true },
  {
    id: 'first_step',
    label: 'Three actions I will take in the next 30 days',
    type: 'table',
    options: ['Action 1', 'Action 2', 'Action 3'],
    columns: [{ label: 'Action', kind: 'text' }, { label: 'Date of completion', kind: 'date' }],
    required: true,
  },
  { id: 'risks', label: 'What could stop you from reaching this goal?', type: 'textarea', required: true },
  { id: 'support', label: 'What support do you want from GESoM?', type: 'textarea', required: true },
  {
    id: 'declaration',
    label: 'I have set these goals myself, and I will review my progress with my mentor every fortnight.',
    type: 'choice',
    options: ['Yes'],
    required: true,
  },
];

// The blanks of a per-line or table question: the key each answer is stored
// under, what kind of answer it takes, and whether it may be left empty.
function goalCells(q) {
  const rows = Array.isArray(q.options) ? q.options : [];
  if (q.type === 'table') {
    const cols = Array.isArray(q.columns) ? q.columns : [];
    return rows.flatMap((row) => cols.map((c) => ({
      key: goalCellKey(row, c.label), kind: GOAL_COLUMN_KINDS.includes(c.kind) ? c.kind : 'text', optional: false,
    })));
  }
  const kind = { numbers: 'number', ratings: 'rating', months: 'month' }[q.type] || 'text';
  return rows.map((row) => ({ key: row, kind, optional: goalLineOptional(row) }));
}

// Whether an answer really answers its question. A question with several
// blanks wants every one filled, bar those marked optional; a rating of 0
// means the slider was never moved. An older free-text answer to what is now
// such a question does not count — the student is asked again, in the new
// shape.
function goalAnswered(q, value) {
  if (!q || q.type === 'heading') return true;
  if (GOAL_GRID_TYPES.includes(q.type)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const cells = goalCells(q);
    return cells.length > 0 && cells.every((cell) => {
      if (cell.optional) return true;
      const v = String(value[cell.key] ?? '').trim();
      return cell.kind === 'rating' ? Number(v) >= 1 : v !== '';
    });
  }
  if (value && typeof value === 'object') return false;
  const v = String(value ?? '').trim();
  // "Other" picked but never worded is not an answer.
  if (q.type === 'choice' && q.allowOther && /^Other:\s*$/i.test(v)) return false;
  return v !== '';
}

function cleanGoalCell(kind, v, name, max) {
  if (kind === 'number') {
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(v)) return { error: `"${name}" needs a number` };
    return { value: v };
  }
  if (kind === 'rating') {
    const n = Number(v);
    if (n === 0) return { value: '' };
    if (!Number.isInteger(n) || n < 1 || n > max) return { error: `"${name}" needs a rating from 1 to ${max}` };
    return { value: String(n) };
  }
  if (kind === 'month') {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) return { error: `"${name}" needs a month and year` };
    return { value: v };
  }
  if (kind === 'date') {
    if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v)) return { error: `"${name}" needs a date` };
    return { value: v };
  }
  return { value: v.slice(0, 500) };
}

// Put an answer into the shape its question holds. Returns { value } or
// { error }. Anything not offered by the question is dropped, not stored.
function cleanGoalAnswer(q, raw) {
  if (GOAL_GRID_TYPES.includes(q.type)) {
    // An earlier free-text answer the student has not touched: keep it.
    if (typeof raw === 'string') return { value: raw.slice(0, 4000) };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { value: {} };
    const max = Math.min(10, Math.max(2, parseInt(q.scaleMax, 10) || 5));
    const out = {};
    const cells = goalCells(q);
    for (const cell of cells) {
      const v = String(raw[cell.key] ?? '').trim();
      if (v === '') continue;
      const cleaned = cleanGoalCell(cell.kind, v, cell.key, max);
      if (cleaned.error) return cleaned;
      if (cleaned.value !== '') out[cell.key] = cleaned.value;
    }
    // One line of the student's own, when the question allows it.
    if (q.allowOther && q.type !== 'table' && q.type !== 'ratings') {
      const own = Object.keys(raw).find((k) => /^Other:\s*\S/.test(k) && String(raw[k] ?? '').trim());
      if (own) {
        const key = `Other: ${own.replace(/^Other:\s*/, '').trim().slice(0, 150)}`;
        const cleaned = cleanGoalCell(cells[0] ? cells[0].kind : 'text', String(raw[own]).trim(), key, max);
        if (cleaned.error) return cleaned;
        out[key] = cleaned.value;
      }
    }
    return { value: out };
  }
  if (raw && typeof raw === 'object') return { value: '' };
  const v = String(raw ?? '').trim();
  if (q.type === 'number' && v !== '' && !/^\d{1,9}(\.\d{1,2})?$/.test(v)) {
    return { error: `"${q.label}" needs a number` };
  }
  if (q.type === 'choice' && v !== '') {
    const offered = (Array.isArray(q.options) ? q.options : []).includes(v);
    if (!offered && !(q.allowOther && /^Other:/i.test(v))) return { error: `Pick one of the options for "${q.label}"` };
  }
  return { value: v.slice(0, 4000) };
}


// Which of those questions a particular set of answers calls for. A branch
// hangs off a choice that may itself be hidden, so this walks in order and
// treats a question whose controller never came up as hidden too.
function visibleGoalQuestions(questions, answers = {}) {
  const shown = new Map();
  const out = [];
  for (const q of Array.isArray(questions) ? questions : []) {
    let visible = true;
    const rule = q && q.showIf;
    if (rule && rule.questionId) {
      const controller = shown.get(rule.questionId);
      const values = Array.isArray(rule.values) ? rule.values : [];
      visible = !!controller && values.includes(String((answers || {})[rule.questionId] ?? ''));
    }
    shown.set(q.id, visible);
    if (visible) out.push(q);
  }
  return out;
}

const StudentGoal = sequelize.define('StudentGoal', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  academicSessionId: { type: DataTypes.UUID, allowNull: true },
  title: { type: DataTypes.STRING(500), allowNull: false },
  // { [questionId]: answer }
  answers: { type: DataTypes.JSON, allowNull: false, defaultValue: {} },
  // The day the goal should be reached; defaults to the session end date.
  targetDate: { type: DataTypes.DATEONLY, allowNull: true },
  status: { type: DataTypes.ENUM('PENDING', 'APPROVED', 'REJECTED'), allowNull: false, defaultValue: 'PENDING' },
  approvedBy: { type: DataTypes.UUID, allowNull: true },
  approvedAt: { type: DataTypes.DATE, allowNull: true },
  decisionNote: { type: DataTypes.TEXT, allowNull: true },
}, {
  tableName: 'student_goals',
  timestamps: true,
  underscored: true,
  indexes: [{ unique: true, name: 'student_goal_user', fields: ['user_id'] }],
});

// A milestone a member of staff places on every student's timeline in one
// session, optionally with questions for the students to answer.
const RoadmapMilestone = sequelize.define('RoadmapMilestone', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  academicSessionId: { type: DataTypes.UUID, allowNull: false },
  // null = everyone in the session; set = only that student's timeline.
  userId: { type: DataTypes.UUID, allowNull: true },
  title: { type: DataTypes.STRING(300), allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: true },
  dueDate: { type: DataTypes.DATEONLY, allowNull: false },
  // A key the front-end maps to an icon, e.g. 'flag' | 'book' | 'target'.
  icon: { type: DataTypes.STRING(40), allowNull: false, defaultValue: 'target' },
  // [{ id, label, type: 'text' | 'textarea' | 'choice', options: [], required }]
  questions: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
  createdBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'roadmap_milestones',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['academic_session_id'] }, { fields: ['user_id'] }],
});

// One student's answers to a staff milestone.
const RoadmapMilestoneResponse = sequelize.define('RoadmapMilestoneResponse', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  milestoneId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  answers: { type: DataTypes.JSON, allowNull: false, defaultValue: {} },
  submittedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
}, {
  tableName: 'roadmap_milestone_responses',
  timestamps: true,
  underscored: true,
  indexes: [{ unique: true, name: 'rmr_milestone_user', fields: ['milestone_id', 'user_id'] }],
});

// Something the student puts on their own timeline: a milestone they set
// themselves, or an achievement they have already earned.
const StudentMilestone = sequelize.define('StudentMilestone', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  academicSessionId: { type: DataTypes.UUID, allowNull: true },
  title: { type: DataTypes.STRING(300), allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: true },
  date: { type: DataTypes.DATEONLY, allowNull: false },
  type: { type: DataTypes.ENUM('MILESTONE', 'ACHIEVEMENT'), allowNull: false, defaultValue: 'MILESTONE' },
}, {
  tableName: 'student_milestones',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['user_id'] }],
});

// One row, holding settings staff can change — currently the questions the
// goal orb asks. Kept as JSON so adding a setting needs no migration.
// Portal-wide settings an admin can change from the Settings page — the
// email account outgoing mail is sent from, for one. Values are JSON; a
// secret inside one (a mail password) is stored encrypted, never as typed.
const AppSetting = sequelize.define('AppSetting', {
  key: { type: DataTypes.STRING(64), primaryKey: true },
  value: { type: DataTypes.JSON, allowNull: false, defaultValue: {} },
  updatedBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'app_settings',
  timestamps: true,
  underscored: true,
});

const RoadmapSetting = sequelize.define('RoadmapSetting', {
  key: { type: DataTypes.STRING(64), primaryKey: true },
  value: { type: DataTypes.JSON, allowNull: false, defaultValue: {} },
  updatedBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'roadmap_settings',
  timestamps: true,
  underscored: true,
});

// When staff remove a student's goal, the student is told once: they get a
// note about what was removed and then a fresh roadmap to set up.
const RoadmapGoalNotice = sequelize.define('RoadmapGoalNotice', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  title: { type: DataTypes.STRING(500), allowNull: true },
  reason: { type: DataTypes.TEXT, allowNull: true },
  deletedBy: { type: DataTypes.UUID, allowNull: true },
  acknowledgedAt: { type: DataTypes.DATE, allowNull: true },
}, {
  tableName: 'roadmap_goal_notices',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['user_id'] }],
});

// constraints: false everywhere — these tables only ever reference existing
// rows, and no roadmap row may cascade into student or session data.
StudentGoal.belongsTo(User, { foreignKey: 'userId', as: 'Student', constraints: false });
StudentGoal.belongsTo(User, { foreignKey: 'approvedBy', as: 'ApprovedByUser', constraints: false });
StudentGoal.belongsTo(AcademicSession, { foreignKey: 'academicSessionId', as: 'Session', constraints: false });
RoadmapMilestone.belongsTo(User, { foreignKey: 'createdBy', as: 'Creator', constraints: false });
RoadmapMilestone.belongsTo(User, { foreignKey: 'userId', as: 'Student', constraints: false });
RoadmapMilestone.belongsTo(AcademicSession, { foreignKey: 'academicSessionId', as: 'Session', constraints: false });
RoadmapMilestone.hasMany(RoadmapMilestoneResponse, { foreignKey: 'milestoneId', as: 'Responses', constraints: false });
RoadmapMilestoneResponse.belongsTo(RoadmapMilestone, { foreignKey: 'milestoneId', as: 'Milestone', constraints: false });
RoadmapMilestoneResponse.belongsTo(User, { foreignKey: 'userId', as: 'Student', constraints: false });
StudentMilestone.belongsTo(User, { foreignKey: 'userId', as: 'Student', constraints: false });
StudentMilestone.belongsTo(AcademicSession, { foreignKey: 'academicSessionId', as: 'Session', constraints: false });
RoadmapGoalNotice.belongsTo(User, { foreignKey: 'userId', as: 'Student', constraints: false });
RoadmapGoalNotice.belongsTo(User, { foreignKey: 'deletedBy', as: 'DeletedByUser', constraints: false });

// Messaging Models


// ---------------------------------------------------------------------------
// Forms — Google-Forms-style forms built by staff.
//
// A form is PUBLIC (anyone with the link, no login) or PRIVATE (login
// required, and the responder's name/email/session are filled in for them).
// ---------------------------------------------------------------------------
// This MySQL build hands JSON columns back as strings, so every JSON column
// needs a getter that parses them — the same workaround the older models above
// write out by hand.
const jsonGet = (column, fallback) => function get() {
  const raw = this.getDataValue(column);
  if (typeof raw !== 'string') return raw === null || raw === undefined ? fallback : raw;
  try {
    const parsed = JSON.parse(raw);
    return parsed === null ? fallback : parsed;
  } catch {
    return fallback;
  }
};

const FORM_FIELD_TYPES = [
  'short_text', 'long_text', 'number', 'email', 'phone', 'date',
  'single_choice', 'multi_choice', 'dropdown', 'file',
];

// The styling presets a form can be built with. Stored as a name, not as
// colours, so the look can be reworked later without rewriting any rows.
const FORM_THEMES = ['indigo', 'emerald', 'ocean', 'rose', 'amber', 'violet', 'slate', 'night'];

const Form = sequelize.define('Form', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  title: { type: DataTypes.STRING(300), allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: true },
  // The public link is /f/<slug>. Unguessable so an unlisted form stays unlisted.
  slug: { type: DataTypes.STRING(64), allowNull: false, unique: true },
  audience: { type: DataTypes.ENUM('PUBLIC', 'PRIVATE'), allowNull: false, defaultValue: 'PRIVATE' },
  status: { type: DataTypes.ENUM('DRAFT', 'PUBLISHED', 'CLOSED'), allowNull: false, defaultValue: 'DRAFT' },
  // [{ id, label, labelRich, type, options: [{label, rich, media}], required,
  //    placeholder, help, helpRich, media, accept, maxSizeMb }]
  //
  // Rich text is stored as a span tree, never as HTML: nothing a builder
  // types is ever handed to a browser as markup, so there is no injection
  // surface. `label` keeps the flattened plain text for CSV headers and
  // tallies, and stays the value a choice answer is matched against.
  fields: { type: DataTypes.JSON, allowNull: false, defaultValue: [], get: jsonGet('fields', []) },
  // Banner across the top of the form, and the styling preset it uses.
  headerImageUrl: { type: DataTypes.STRING(1024), allowNull: true },
  theme: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'indigo' },
  // The rotating QR code: when required, the form opens only from a code that
  // is still live, so a screenshot of one goes stale. qrWindowSeconds is how
  // long a code lasts on screen.
  requireQrToken: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  qrWindowSeconds: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 20 },
  // The secret in a display link. Anyone holding it can put the rotating code
  // on a screen without signing in, which is the point: several scanning
  // points at once. Clearing it kills every link already handed out.
  displayKey: { type: DataTypes.STRING(64), allowNull: true },
  // A responder is asked for these every time they open the form.
  collectLocation: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  collectDevice: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  // When set, a refused location blocks the submission instead of being noted.
  locationRequired: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  // PRIVATE forms only — one row per signed-in responder.
  oneResponsePerUser: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  // The reference point for the security check: staff capture where they are,
  // and every response is measured against it.
  checkLatitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
  checkLongitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
  checkLabel: { type: DataTypes.STRING(255), allowNull: true },
  checkSetAt: { type: DataTypes.DATE, allowNull: true },
  checkSetBy: { type: DataTypes.UUID, allowNull: true },
  publishedAt: { type: DataTypes.DATE, allowNull: true },
  // A published form can be scheduled: it turns nobody away before opensAt
  // and nobody in after closesAt. Either may be null.
  opensAt: { type: DataTypes.DATE, allowNull: true },
  closesAt: { type: DataTypes.DATE, allowNull: true },
  createdBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'forms',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['created_by'] }, { fields: ['status'] }],
});

const FormResponse = sequelize.define('FormResponse', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  formId: { type: DataTypes.UUID, allowNull: false },
  // null on a public form — nobody was signed in.
  userId: { type: DataTypes.UUID, allowNull: true },
  // Copied in at submit time so the report still reads correctly after a
  // student's name or enrolment changes.
  respondentName: { type: DataTypes.STRING(255), allowNull: true },
  respondentEmail: { type: DataTypes.STRING(255), allowNull: true },
  respondentRegNo: { type: DataTypes.STRING(100), allowNull: true },
  respondentSession: { type: DataTypes.STRING(255), allowNull: true },
  // { fieldId: value } — a multi_choice value is an array.
  answers: { type: DataTypes.JSON, allowNull: false, defaultValue: {}, get: jsonGet('answers', {}) },
  latitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
  longitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true },
  // Metres of uncertainty the browser reported for that fix.
  locationAccuracy: { type: DataTypes.FLOAT, allowNull: true },
  locationStatus: {
    type: DataTypes.ENUM('GRANTED', 'DENIED', 'UNAVAILABLE', 'NOT_ASKED'),
    allowNull: false,
    defaultValue: 'NOT_ASKED',
  },
  // A browser cannot read a MAC address — no web API exposes one. This is a
  // hash of the signals it does expose (user agent, platform, screen, time
  // zone, CPU/memory hints, canvas and WebGL), which is stable enough to spot
  // the same device answering twice.
  deviceFingerprint: { type: DataTypes.STRING(64), allowNull: true },
  deviceLabel: { type: DataTypes.STRING(255), allowNull: true },
  deviceDetails: { type: DataTypes.JSON, allowNull: true, get: jsonGet('deviceDetails', null) },
  deviceStatus: {
    type: DataTypes.ENUM('GRANTED', 'DENIED', 'NOT_ASKED'),
    allowNull: false,
    defaultValue: 'NOT_ASKED',
  },
  userAgent: { type: DataTypes.TEXT, allowNull: true },
  ipAddress: { type: DataTypes.STRING(64), allowNull: true },
}, {
  tableName: 'form_responses',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['form_id'] },
    { fields: ['user_id'] },
    { fields: ['device_fingerprint'] },
  ],
});

// constraints: false — a form never cascades into user data, and deleting a
// user must not silently take their responses with it.
Form.belongsTo(User, { foreignKey: 'createdBy', as: 'Creator', constraints: false });
Form.hasMany(FormResponse, { foreignKey: 'formId', as: 'Responses', constraints: false });
FormResponse.belongsTo(Form, { foreignKey: 'formId', as: 'Form', constraints: false });
FormResponse.belongsTo(User, { foreignKey: 'userId', as: 'Respondent', constraints: false });


// ─── Projects: staff list projects for a session, students pick three
// preferences (alone, or by proposing a team classmates accept), then staff
// match everyone into teams. One "round" per session per project term.
const ProjectRound = sequelize.define('ProjectRound', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  academicSessionId: { type: DataTypes.UUID, allowNull: false },
  title: { type: DataTypes.STRING(200), allowNull: false },
  instructions: { type: DataTypes.TEXT, allowNull: true },
  // DRAFT (staff only) → OPEN (students choose) → CLOSED (matching) → PUBLISHED (teams shown)
  status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'DRAFT' },
  teamSize: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 5 },
  minTeamSize: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 3 },
  preferenceCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 3 },
  // How many teams one project may take; empty = worked out from head count.
  teamsPerProject: { type: DataTypes.INTEGER, allowNull: true },
  // Spread teams evenly over the projects' mentor boards.
  balanceBoards: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  // Once teams are published, students may ask to swap places.
  swapsOpen: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  // Team chat for students once teams are published.
  chatOpen: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  // Assessment rubric set by staff: [{ id, name, max, description }].
  rubric: { type: DataTypes.TEXT, allowNull: true },
  closesAt: { type: DataTypes.DATE, allowNull: true },
  matchedAt: { type: DataTypes.DATE, allowNull: true },
  matchSummary: { type: DataTypes.JSON, allowNull: true },
  publishedAt: { type: DataTypes.DATE, allowNull: true },
  createdBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'project_rounds',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['academic_session_id'] }],
});

// Faculty name, email and mentor board are for staff only — never sent to students.
const ProjectItem = sequelize.define('ProjectItem', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  roundId: { type: DataTypes.UUID, allowNull: false },
  code: { type: DataTypes.STRING(16), allowNull: true },
  title: { type: DataTypes.STRING(500), allowNull: false },
  domain: { type: DataTypes.STRING(120), allowNull: true },
  problem: { type: DataTypes.TEXT, allowNull: true },
  expectedOutput: { type: DataTypes.TEXT, allowNull: true },
  industryPartner: { type: DataTypes.TEXT, allowNull: true },
  roles: { type: DataTypes.TEXT, allowNull: true },
  skills: { type: DataTypes.TEXT, allowNull: true },
  notes: { type: DataTypes.TEXT, allowNull: true },
  facultyName: { type: DataTypes.STRING(200), allowNull: true },
  facultyEmail: { type: DataTypes.STRING(200), allowNull: true },
  mentorBoard: { type: DataTypes.STRING(60), allowNull: true },
  maxTeams: { type: DataTypes.INTEGER, allowNull: true },
  sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  // Shown to students with a badge and listed first; the label is optional
  // (e.g. "Industry partner"), otherwise "Highlighted".
  highlighted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  highlightLabel: { type: DataTypes.STRING(60), allowNull: true },
  // TEAM: students are matched into teams. SELECTION: no teams — staff pick
  // students from the applicants on merit, as a list (seats = how many).
  selectionMode: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'TEAM' },
  seats: { type: DataTypes.INTEGER, allowNull: true },
}, {
  tableName: 'project_items',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['round_id'] }],
});

// A student's ranked choice. proposalId is set when the choice came from a
// team proposal (theirs, or one they accepted).
const ProjectPreference = sequelize.define('ProjectPreference', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  roundId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  projectId: { type: DataTypes.UUID, allowNull: false },
  rank: { type: DataTypes.INTEGER, allowNull: false },
  proposalId: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'project_preferences',
  timestamps: true,
  underscored: true,
  indexes: [
    { unique: true, fields: ['round_id', 'user_id', 'project_id'] },
    { fields: ['project_id'] },
  ],
});

const ProjectProposal = sequelize.define('ProjectProposal', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  roundId: { type: DataTypes.UUID, allowNull: false },
  projectId: { type: DataTypes.UUID, allowNull: false },
  proposerId: { type: DataTypes.UUID, allowNull: false },
  status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'ACTIVE' }, // ACTIVE | WITHDRAWN
}, {
  tableName: 'project_proposals',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['round_id'] }],
});

// Everyone invited to a proposal other than the proposer.
const ProjectProposalMember = sequelize.define('ProjectProposalMember', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  proposalId: { type: DataTypes.UUID, allowNull: false },
  roundId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  // INVITED | ACCEPTED | DECLINED | LEFT | CANCELLED
  status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'INVITED' },
  respondedAt: { type: DataTypes.DATE, allowNull: true },
}, {
  tableName: 'project_proposal_members',
  timestamps: true,
  underscored: true,
  indexes: [
    { unique: true, fields: ['proposal_id', 'user_id'] },
    { fields: ['round_id', 'user_id'] },
  ],
});

const ProjectTeam = sequelize.define('ProjectTeam', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  roundId: { type: DataTypes.UUID, allowNull: false },
  projectId: { type: DataTypes.UUID, allowNull: false },
  number: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
  // MATCHED (from preferences) | NON_RESPONDER | MANUAL
  kind: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'MATCHED' },
  // The mentor board that looks after this team. Null = its project's board.
  board: { type: DataTypes.STRING(60), allowNull: true },
}, {
  tableName: 'project_teams',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['round_id'] }],
});

const ProjectTeamMember = sequelize.define('ProjectTeamMember', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  teamId: { type: DataTypes.UUID, allowNull: false },
  roundId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  // Which of the student's preferences this is (1–3); 0 = none of them.
  matchedRank: { type: DataTypes.INTEGER, allowNull: true },
  proposalId: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'project_team_members',
  timestamps: true,
  underscored: true,
  indexes: [
    { unique: true, fields: ['round_id', 'user_id'] },
    { fields: ['team_id'] },
  ],
});

// A student picked by staff for a selection-mode project. One per student
// per round; selected students are left out of team matching.
const ProjectSelection = sequelize.define('ProjectSelection', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  roundId: { type: DataTypes.UUID, allowNull: false },
  projectId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  selectedBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'project_selections',
  timestamps: true,
  underscored: true,
  indexes: [
    { unique: true, fields: ['round_id', 'user_id'] },
    { fields: ['project_id'] },
  ],
});

// Applicants staff have turned down for a selection project. Staff only;
// a student can be rejected on one project and selected on another.
const ProjectRejection = sequelize.define('ProjectRejection', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  roundId: { type: DataTypes.UUID, allowNull: false },
  projectId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  rejectedBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'project_rejections',
  timestamps: true,
  underscored: true,
  indexes: [
    { unique: true, fields: ['project_id', 'user_id'] },
    { fields: ['round_id'] },
  ],
});

// Faculty who sit on a mentor board for a round. They approve swaps that
// move a student into or out of a team their board looks after.
const ProjectBoardMember = sequelize.define('ProjectBoardMember', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  roundId: { type: DataTypes.UUID, allowNull: false },
  board: { type: DataTypes.STRING(60), allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  addedBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'project_board_members',
  timestamps: true,
  underscored: true,
  indexes: [
    { unique: true, name: 'pbm_round_board_user', fields: ['round_id', 'board', 'user_id'] },
    { fields: ['user_id'] },
  ],
});

// Two students asking to trade places between their teams. The other student
// accepts first; then a faculty member from each team's board approves.
// REQUESTED -> ACCEPTED -> DONE, or DECLINED / CANCELLED / REJECTED / VOID
// (VOID: one of them changed team before it went through).
const ProjectSwap = sequelize.define('ProjectSwap', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  roundId: { type: DataTypes.UUID, allowNull: false },
  requesterId: { type: DataTypes.UUID, allowNull: false },
  targetId: { type: DataTypes.UUID, allowNull: false },
  requesterTeamId: { type: DataTypes.UUID, allowNull: false },
  targetTeamId: { type: DataTypes.UUID, allowNull: false },
  requesterBoard: { type: DataTypes.STRING(60), allowNull: true },
  targetBoard: { type: DataTypes.STRING(60), allowNull: true },
  status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'REQUESTED' },
  message: { type: DataTypes.TEXT, allowNull: true },
  respondedAt: { type: DataTypes.DATE, allowNull: true },
  requesterBoardBy: { type: DataTypes.UUID, allowNull: true },
  requesterBoardAt: { type: DataTypes.DATE, allowNull: true },
  targetBoardBy: { type: DataTypes.UUID, allowNull: true },
  targetBoardAt: { type: DataTypes.DATE, allowNull: true },
  decidedBy: { type: DataTypes.UUID, allowNull: true },
  decidedAt: { type: DataTypes.DATE, allowNull: true },
  note: { type: DataTypes.TEXT, allowNull: true },
}, {
  tableName: 'project_swaps',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['round_id'] }, { fields: ['requester_id'] }, { fields: ['target_id'] }],
});

// A board's meeting links and notices, for all its teams or one team.
// Students see them as coming from the board, never from a named faculty.
const ProjectBoardPost = sequelize.define('ProjectBoardPost', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  roundId: { type: DataTypes.UUID, allowNull: false },
  board: { type: DataTypes.STRING(60), allowNull: false },
  teamId: { type: DataTypes.UUID, allowNull: true },
  // MEETING | NOTICE
  kind: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'NOTICE' },
  title: { type: DataTypes.STRING(200), allowNull: false },
  body: { type: DataTypes.TEXT, allowNull: true },
  link: { type: DataTypes.STRING(500), allowNull: true },
  meetingAt: { type: DataTypes.DATE, allowNull: true },
  authorId: { type: DataTypes.UUID, allowNull: false },
}, {
  tableName: 'project_board_posts',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['round_id'] }, { fields: ['team_id'] }],
});

// Team chat: text only, read by staff.
const ProjectTeamMessage = sequelize.define('ProjectTeamMessage', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  roundId: { type: DataTypes.UUID, allowNull: false },
  teamId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  body: { type: DataTypes.TEXT, allowNull: false },
  hiddenBy: { type: DataTypes.UUID, allowNull: true },
}, {
  tableName: 'project_team_messages',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['team_id', 'created_at'] }],
});

// One faculty member's marks for one student, against the round's rubric.
// Hidden from students. A student's final mark is the average over faculty.
const ProjectMark = sequelize.define('ProjectMark', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  roundId: { type: DataTypes.UUID, allowNull: false },
  teamId: { type: DataTypes.UUID, allowNull: false },
  studentId: { type: DataTypes.UUID, allowNull: false },
  facultyId: { type: DataTypes.UUID, allowNull: false },
  scores: { type: DataTypes.TEXT, allowNull: false },
  comment: { type: DataTypes.TEXT, allowNull: true },
}, {
  tableName: 'project_marks',
  timestamps: true,
  underscored: true,
  indexes: [
    { unique: true, name: 'pmark_round_student_faculty', fields: ['round_id', 'student_id', 'faculty_id'] },
    { fields: ['team_id'] },
  ],
});

// A file on a project (added by its creator, its board or staff), or
// attached to a board notice for students.
const ProjectFile = sequelize.define('ProjectFile', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  roundId: { type: DataTypes.UUID, allowNull: false },
  projectId: { type: DataTypes.UUID, allowNull: true },
  postId: { type: DataTypes.UUID, allowNull: true },
  name: { type: DataTypes.STRING(255), allowNull: false },
  url: { type: DataTypes.STRING(1000), allowNull: false },
  size: { type: DataTypes.INTEGER, allowNull: true },
  mimeType: { type: DataTypes.STRING(120), allowNull: true },
  uploadedBy: { type: DataTypes.UUID, allowNull: false },
}, {
  tableName: 'project_files',
  timestamps: true,
  underscored: true,
  indexes: [{ fields: ['project_id'] }, { fields: ['post_id'] }, { fields: ['round_id'] }],
});

ProjectItem.belongsTo(ProjectRound, { foreignKey: 'roundId', constraints: false });
ProjectProposal.hasMany(ProjectProposalMember, { foreignKey: 'proposalId', as: 'Members', constraints: false });
ProjectTeam.hasMany(ProjectTeamMember, { foreignKey: 'teamId', as: 'Members', constraints: false });


module.exports = {
  FORM_FIELD_TYPES,
  FORM_THEMES,
  Form,
  FormResponse,
  GOAL_QUESTIONS,
  GOAL_QUESTION_TYPES,
  GOAL_GRID_TYPES,
  GOAL_COLUMN_KINDS,
  goalAnswered,
  cleanGoalAnswer,
  visibleGoalQuestions,
  RoadmapSetting,
  AppSetting,
  ProjectRound,
  ProjectItem,
  ProjectPreference,
  ProjectProposal,
  ProjectProposalMember,
  ProjectTeam,
  ProjectTeamMember,
  ProjectSelection,
  ProjectRejection,
  ProjectBoardMember,
  ProjectSwap,
  ProjectBoardPost,
  ProjectTeamMessage,
  ProjectMark,
  ProjectFile,
  StudentGoal,
  RoadmapGoalNotice,
  RoadmapMilestone,
  RoadmapMilestoneResponse,
  StudentMilestone,
  sequelize,
  ExamCourse,
  ExamCourseAssignee,
  CourseOutcome,
  ExamQuestion,
  QUESTION_DIFFICULTIES,
  QUESTION_TYPES,
  FacultyAchievementMedia,
  SessionSection,
  GradeSheet,
  StudentGrade,
  GRADE_VALUES,
  StudentNOC,
  User,
  Role,
  AcademicSession,
  StudentSession,
  UserRole,
  StudentProfile,
  SessionCategory,
  StudentSessionCategory,
  Assessment,
  AssessmentQuestion,
  AssessmentAssignment,
  AssessmentDistribution,
  AssessmentSubmission,
  AssessmentResponse,
  Rubric,
  RubricCriteria,
  RubricScore,
  MentorTeam,
  MentorTeamMember,
  MentorRequirement,
  MentorResponse,
  Announcement,
  SIP,
  SIPWeeklyUpdate,
  SIPRequirement,
  SIPQuestion,
  SIPQuestionAnswer,
  ShareLink,
  FacultyTask,
  FacultyNote,
  FacultyGroup,
  FacultyGroupMember,
  FacultyTaskUpdate,
  Event,
  BlockedDate,
  LandingContent,
  DEPARTMENT_CATEGORIES,
  DEPARTMENT_CATEGORY_KEYS,
  Department,
  DepartmentEntry,
  Class,
  ClassRepresentative,
  ClassAttendance,
  Certification,
  CertificateAssignment,
  WorkBlock,
  FacultyAchievement,
  MentorFeedbackMessage,
  NotificationPrompt,
  NotificationPromptResponse,
};
