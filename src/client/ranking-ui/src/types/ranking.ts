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
  table?: string | number;
  b?: number;
  status: 'correct' | 'wrong' | 'timeout';
}

export type QuestionDetailMap = Record<string, QuestionDetailItem[]>;

export interface StepCategoryStats {
  correct: number;
  wrong: number;
}

export type StepDetailMap = Record<string, Record<string, StepCategoryStats>>;

export interface StepErrorDetail {
  operation: OperationType;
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
  avatar?: AvatarConfig;
  gamesPlayed?: number;
  avgPct?: number;
}

export interface RankingRow {
  id: number;
  name: string;
  grade?: string;
  score: number;
  pct: number;
  correct: number;
  wrong: number;
  timeout: number;
  total?: number;
  streak: number;
  gameMode: 'solo' | 'duel' | 'online' | 'operations' | string;
  setupMode?: string;
  mpGameMode?: string;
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
