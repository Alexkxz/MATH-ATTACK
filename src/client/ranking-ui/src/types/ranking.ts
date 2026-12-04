export type OperationType = '×' | '+' | '−' | '÷';

export interface OpResult {
  correct: number;
  wrong: number;
  timeout: number;
  total: number;
}

export type TableDetailMap = Record<string, Record<string, OpResult>>;

export interface QuestionDetailItem {
  question: string;
  operation?: string;
  table?: string | number;
  a?: number | null;
  b?: number;
  dividend?: number | null;
  status: 'correct' | 'wrong' | 'timeout';
  mode?: 'individual' | 'operations' | 'problems' | 'unclassified' | string;
  activityMode?: 'number-writing' | 'number-reading' | string | null;
  digitLevel?: number | null;
  numberSense?: boolean;
  problemKind?: string | null;
  answerMode?: string | null;
  studentAnswer?: unknown;
  expectedAnswer?: unknown;
  elapsedMs?: number | null;
}

export type QuestionDetailMap = Record<string, QuestionDetailItem[]>;

export interface StepCategoryStats {
  correct: number;
  wrong: number;
}

export type StepDetailMap = Record<string, Record<string, StepCategoryStats>>;

export interface StepErrorDetail {
  operation: OperationType;
  questionMode?: 'individual' | 'operations' | 'problems' | 'unclassified' | string;
  questionNumber: number;
  question: string;
  table?: string | number | null;
  stepNumber: number;
  stepType: string;
  stepNote?: string;
  place?: number | null;
  placeLabel?: string;
  row?: number | null;
  stage?: number | null;
  entered: string;
  expected: string;
  occurredAt?: string;
}

export interface AvatarConfig {
  style?: 'human' | 'animal' | 'extraterrestrial' | 'robot' | string;
  animal?: string;
  extraterrestrial?: string;
  robot?: string;
  skin?: string;
  headShape?: string;
  brows?: string;
  hairStyle?: string;
  hairColor?: string;
  eyeType?: string;
  eyeColor?: string;
  mouth?: string;
  accessory?: string;
  ears?: string;
  nose?: string;
  furColor?: string;
  furPattern?: string;
  alienColor?: string;
  antennaStyle?: string;
  antennaColor?: string;
  robotShell?: string;
  robotScreen?: string;
}

export interface PlayerAccount {
  id?: string | number;
  name: string;
  grade?: string;
  group?: string;
  groupLabel?: string;
  avatar?: AvatarConfig;
  gamesPlayed?: number;
  avgPct?: number;
}

export interface RankingRow {
  id: number;
  name: string;
  playerId?: string | null;
  grade?: string;
  score: number;
  pct: number;
  correct: number;
  wrong: number;
  timeout: number;
  total?: number;
  duration?: number;
  streak: number;
  gameMode: 'solo' | 'duel' | 'online' | 'operations' | string;
  setupMode?: string;
  mpGameMode?: string;
  gameId?: string | number | null;
  sessionId?: string | null;
  isWinner?: boolean;
  gameType?: string;
  difficulty?: string;
  vs?: string;
  date: string;
  time: string;
  publishedAt?: string;
  createdAt?: string;
  isExam?: boolean;
  complete?: boolean;
  tables?: number[];
  tblResults: Record<string, OpResult>;
  tableDetail?: TableDetailMap;
  questionDetail?: QuestionDetailMap;
  stepDetail?: StepDetailMap;
  stepErrors?: StepErrorDetail[];
  problemResults?: ProblemResultSummary | null;
  // Pruebas oficiales
  testId?: string;
  testTitle?: string;
  testName?: string;
  title?: string;
  attemptId?: string;
  officialAttemptId?: string;
  rankingPublicationId?: string;
  groupId?: string;
  group?: string;
  groups?: Array<{ groupId: string; name: string; grade: string; schoolYear: string }>;
  rewardSettlementId?: string;
  rewardStatus?: string;
  rewardSettlement?: {
    status: 'completed' | 'pending' | 'applied' | string;
  };
}

export interface ProblemAttempt {
  stage: 'keyword' | 'operation' | 'solve' | string;
  response: string;
  correct: boolean;
  expected: string;
  at?: number;
}

export interface ProblemResultItem {
  problemId: string;
  operation: OperationType;
  problem: string;
  completed: boolean;
  firstTryCorrect: boolean;
  needsRetry: boolean;
  attemptCount?: number;
  elapsedMs: number;
  identificationCorrect: boolean;
  solvingAttempted: boolean;
  solvingCorrect: boolean;
  attempts: ProblemAttempt[];
}

export interface ProblemResultSummary {
  modality: 'keywords' | 'operation' | 'complete' | string;
  answerMode: 'options' | 'write' | string;
  targetCount: number;
  completedCount: number;
  retryCount: number;
  retryAttempts: number;
  firstTryCorrectCount: number;
  firstTryAccuracy: number;
  averageTimeMs: number;
  bestStreak: number;
  identification: { attempted: number; correct: number; accuracy: number };
  solving: { attempted: number; correct: number; accuracy: number };
  items: ProblemResultItem[];
}

export interface StudentAggregated {
  name: string;
  grade: string;
  games: RankingRow[];
  totalScore: number;
  bestScore: number;
  avgPct: number;
  maxStreak: number;
  opAgg: Record<string, OpResult>;
}
