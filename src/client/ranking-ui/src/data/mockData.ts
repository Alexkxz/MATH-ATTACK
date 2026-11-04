import { PlayerAccount, RankingRow } from '../types/ranking';

export const INITIAL_PLAYERS: PlayerAccount[] = [
  {
    name: 'Mateo González',
    grade: '5°A',
    gamesPlayed: 18,
    avgPct: 94,
    avatar: { skin: 'canela', hairStyle: 'spiky', hairColor: 'black', eyeType: 'normal', eyeColor: 'brown', mouth: 'bigsmile', accessory: 'crown' }
  },
  {
    name: 'Sofía Ramírez',
    grade: '5°A',
    gamesPlayed: 16,
    avgPct: 89,
    avatar: { skin: 'light', hairStyle: 'long', hairColor: 'brown', eyeType: 'stars', eyeColor: 'blue', mouth: 'smile', accessory: 'glasses' }
  },
  {
    name: 'Santiago Morales',
    grade: '4°B',
    gamesPlayed: 14,
    avgPct: 82,
    avatar: { skin: 'caramel', hairStyle: 'curly', hairColor: 'black', eyeType: 'happy', eyeColor: 'brown', mouth: 'smile', accessory: 'cap' }
  },
  {
    name: 'Valentina Torres',
    grade: '4°B',
    gamesPlayed: 12,
    avgPct: 76,
    avatar: { skin: 'miel', hairStyle: 'ponytail', hairColor: 'blonde', eyeType: 'normal', eyeColor: 'green', mouth: 'smile', accessory: 'none' }
  },
  {
    name: 'Emiliano Castro',
    grade: '6°A',
    gamesPlayed: 20,
    avgPct: 91,
    avatar: { skin: 'canela', hairStyle: 'short', hairColor: 'dbrown', eyeType: 'wink', eyeColor: 'brown', mouth: 'bigsmile', accessory: 'none' }
  },
  {
    name: 'Camila Herrera',
    grade: '6°A',
    gamesPlayed: 15,
    avgPct: 88,
    avatar: { skin: 'light', hairStyle: 'wavy', hairColor: 'red', eyeType: 'normal', eyeColor: 'amber', mouth: 'smile', accessory: 'none' }
  },
  {
    name: 'Leonardo Díaz',
    grade: '3°A',
    gamesPlayed: 10,
    avgPct: 68,
    avatar: { skin: 'dark', hairStyle: 'buzz', hairColor: 'black', eyeType: 'normal', eyeColor: 'black', mouth: 'serious', accessory: 'none' }
  },
  {
    name: 'Lucía Mendoza',
    grade: '3°A',
    gamesPlayed: 11,
    avgPct: 74,
    avatar: { skin: 'canela', hairStyle: 'twin', hairColor: 'black', eyeType: 'happy', eyeColor: 'brown', mouth: 'smile', accessory: 'none' }
  },
  {
    name: 'Diego Navarro',
    grade: '5°B',
    gamesPlayed: 8,
    avgPct: 58,
    avatar: { skin: 'caramel', hairStyle: 'short', hairColor: 'black', eyeType: 'normal', eyeColor: 'brown', mouth: 'serious', accessory: 'none' }
  },
  {
    name: 'Isabella Vargas',
    grade: '5°B',
    gamesPlayed: 13,
    avgPct: 85,
    avatar: { skin: 'miel', hairStyle: 'bun', hairColor: 'brown', eyeType: 'stars', eyeColor: 'hazel', mouth: 'smile', accessory: 'none' }
  },
  {
    name: 'Sebastián Ramos',
    grade: '3°A',
    gamesPlayed: 4,
    avgPct: 44,
    avatar: { skin: 'canela', hairStyle: 'short', hairColor: 'black', eyeType: 'normal', eyeColor: 'brown', mouth: 'sad', accessory: 'none' }
  },
  {
    name: 'Mariana Flores',
    grade: '4°B',
    gamesPlayed: 0,
    avgPct: 0,
    avatar: { skin: 'light', hairStyle: 'short', hairColor: 'blonde', eyeType: 'normal', eyeColor: 'blue', mouth: 'smile', accessory: 'none' }
  }
];

export const INITIAL_RANKING_DATA: RankingRow[] = [
  // 1. Mateo González - Top Player (Solo)
  {
    id: 101,
    name: 'Mateo González',
    grade: '5°A',
    score: 9850,
    pct: 96,
    correct: 48,
    wrong: 2,
    timeout: 0,
    streak: 24,
    gameMode: 'solo',
    gameType: 'timed',
    difficulty: 'normal',
    date: '19/10/2026',
    time: '14:22',
    complete: true,
    tblResults: {
      '×': { correct: 20, wrong: 1, timeout: 0, total: 21 },
      '+': { correct: 10, wrong: 0, timeout: 0, total: 10 },
      '−': { correct: 10, wrong: 1, timeout: 0, total: 11 },
      '÷': { correct: 8, wrong: 0, timeout: 0, total: 8 }
    },
    tableDetail: {
      '×': {
        '6': { correct: 5, wrong: 0, timeout: 0, total: 5 },
        '7': { correct: 5, wrong: 1, timeout: 0, total: 6 },
        '8': { correct: 5, wrong: 0, timeout: 0, total: 5 },
        '9': { correct: 5, wrong: 0, timeout: 0, total: 5 }
      },
      '+': {
        '2': { correct: 5, wrong: 0, timeout: 0, total: 5 },
        '3': { correct: 5, wrong: 0, timeout: 0, total: 5 }
      },
      '−': {
        '2': { correct: 5, wrong: 0, timeout: 0, total: 5 },
        '3': { correct: 5, wrong: 1, timeout: 0, total: 6 }
      },
      '÷': {
        '6': { correct: 4, wrong: 0, timeout: 0, total: 4 },
        '8': { correct: 4, wrong: 0, timeout: 0, total: 4 }
      }
    }
  },

  // 2. Emiliano Castro - 6°A Solo
  {
    id: 102,
    name: 'Emiliano Castro',
    grade: '6°A',
    score: 9420,
    pct: 92,
    correct: 46,
    wrong: 3,
    timeout: 1,
    streak: 18,
    gameMode: 'solo',
    gameType: 'streak',
    difficulty: 'hard',
    date: '19/10/2026',
    time: '13:40',
    complete: true,
    tblResults: {
      '×': { correct: 24, wrong: 2, timeout: 1, total: 27 },
      '+': { correct: 12, wrong: 0, timeout: 0, total: 12 },
      '÷': { correct: 10, wrong: 1, timeout: 0, total: 11 }
    },
    tableDetail: {
      '×': {
        '7': { correct: 6, wrong: 1, timeout: 0, total: 7 },
        '8': { correct: 8, wrong: 1, timeout: 0, total: 9 },
        '9': { correct: 10, wrong: 0, timeout: 1, total: 11 }
      }
    }
  },

  // 3. Sofía Ramírez - 5°A Solo
  {
    id: 103,
    name: 'Sofía Ramírez',
    grade: '5°A',
    score: 8900,
    pct: 90,
    correct: 45,
    wrong: 4,
    timeout: 1,
    streak: 15,
    gameMode: 'solo',
    gameType: 'countdown',
    difficulty: 'normal',
    date: '19/10/2026',
    time: '11:15',
    complete: true,
    tblResults: {
      '×': { correct: 18, wrong: 2, timeout: 0, total: 20 },
      '−': { correct: 15, wrong: 1, timeout: 0, total: 16 },
      '÷': { correct: 12, wrong: 1, timeout: 1, total: 14 }
    }
  },

  // 4. Isabella Vargas - 5°B Solo
  {
    id: 104,
    name: 'Isabella Vargas',
    grade: '5°B',
    score: 8450,
    pct: 88,
    correct: 44,
    wrong: 5,
    timeout: 1,
    streak: 14,
    gameMode: 'solo',
    gameType: 'timed',
    difficulty: 'normal',
    date: '18/10/2026',
    time: '16:05',
    complete: true,
    tblResults: {
      '×': { correct: 20, wrong: 3, timeout: 0, total: 23 },
      '+': { correct: 14, wrong: 1, timeout: 1, total: 16 },
      '−': { correct: 10, wrong: 1, timeout: 0, total: 11 }
    }
  },

  // 5. Santiago Morales - 4°B Solo
  {
    id: 105,
    name: 'Santiago Morales',
    grade: '4°B',
    score: 7920,
    pct: 84,
    correct: 42,
    wrong: 6,
    timeout: 2,
    streak: 12,
    gameMode: 'solo',
    gameType: 'lives',
    difficulty: 'normal',
    date: '18/10/2026',
    time: '15:20',
    complete: true,
    tblResults: {
      '×': { correct: 18, wrong: 4, timeout: 1, total: 23 },
      '+': { correct: 14, wrong: 1, timeout: 0, total: 15 },
      '−': { correct: 10, wrong: 1, timeout: 1, total: 12 }
    }
  },

  // 6. Valentina Torres - 4°B Solo
  {
    id: 106,
    name: 'Valentina Torres',
    grade: '4°B',
    score: 7300,
    pct: 78,
    correct: 39,
    wrong: 9,
    timeout: 2,
    streak: 9,
    gameMode: 'solo',
    gameType: 'free',
    difficulty: 'normal',
    date: '17/10/2026',
    time: '10:30',
    complete: true,
    tblResults: {
      '×': { correct: 15, wrong: 5, timeout: 1, total: 21 },
      '+': { correct: 14, wrong: 2, timeout: 0, total: 16 },
      '−': { correct: 10, wrong: 2, timeout: 1, total: 13 }
    }
  },

  // 7. Lucía Mendoza - 3°A Solo
  {
    id: 107,
    name: 'Lucía Mendoza',
    grade: '3°A',
    score: 6850,
    pct: 76,
    correct: 38,
    wrong: 10,
    timeout: 2,
    streak: 8,
    gameMode: 'solo',
    gameType: 'timed',
    difficulty: 'easy',
    date: '17/10/2026',
    time: '09:45',
    complete: true,
    tblResults: {
      '+': { correct: 20, wrong: 4, timeout: 1, total: 25 },
      '−': { correct: 12, wrong: 4, timeout: 1, total: 17 },
      '×': { correct: 6, wrong: 2, timeout: 0, total: 8 }
    }
  },

  // 8. Leonardo Díaz - 3°A Solo
  {
    id: 108,
    name: 'Leonardo Díaz',
    grade: '3°A',
    score: 6100,
    pct: 70,
    correct: 35,
    wrong: 12,
    timeout: 3,
    streak: 7,
    gameMode: 'solo',
    gameType: 'lives',
    difficulty: 'easy',
    date: '16/10/2026',
    time: '11:10',
    complete: true,
    tblResults: {
      '+': { correct: 18, wrong: 5, timeout: 1, total: 24 },
      '−': { correct: 12, wrong: 5, timeout: 2, total: 19 },
      '×': { correct: 5, wrong: 2, timeout: 0, total: 7 }
    }
  },

  // 9. Sebastián Ramos - 3°A (Needs Support)
  {
    id: 109,
    name: 'Sebastián Ramos',
    grade: '3°A',
    score: 3400,
    pct: 46,
    correct: 18,
    wrong: 17,
    timeout: 4,
    streak: 3,
    gameMode: 'solo',
    gameType: 'timed',
    difficulty: 'easy',
    date: '16/10/2026',
    time: '08:50',
    complete: true,
    tblResults: {
      '+': { correct: 10, wrong: 8, timeout: 2, total: 20 },
      '−': { correct: 6, wrong: 7, timeout: 2, total: 15 },
      '×': { correct: 2, wrong: 2, timeout: 0, total: 4 }
    }
  },

  // 10. Multijugador LAN Matches
  {
    id: 201,
    name: 'Mateo González',
    grade: '5°A',
    score: 11200,
    pct: 95,
    correct: 38,
    wrong: 2,
    timeout: 0,
    streak: 20,
    gameMode: 'online',
    mpGameMode: 'race',
    vs: 'Emiliano Castro',
    date: '19/10/2026',
    time: '15:10',
    complete: true,
    tblResults: {
      '×': { correct: 25, wrong: 1, timeout: 0, total: 26 },
      '÷': { correct: 13, wrong: 1, timeout: 0, total: 14 }
    }
  },
  {
    id: 202,
    name: 'Emiliano Castro',
    grade: '6°A',
    score: 10400,
    pct: 90,
    correct: 36,
    wrong: 3,
    timeout: 1,
    streak: 15,
    gameMode: 'online',
    mpGameMode: 'race',
    vs: 'Mateo González',
    date: '19/10/2026',
    time: '15:10',
    complete: true,
    tblResults: {
      '×': { correct: 23, wrong: 2, timeout: 1, total: 26 },
      '÷': { correct: 13, wrong: 1, timeout: 0, total: 14 }
    }
  },
  {
    id: 203,
    name: 'Sofía Ramírez',
    grade: '5°A',
    score: 8700,
    pct: 88,
    correct: 35,
    wrong: 4,
    timeout: 1,
    streak: 11,
    gameMode: 'online',
    mpGameMode: 'rounds',
    vs: 'Santiago Morales',
    date: '18/10/2026',
    time: '12:00',
    complete: true,
    tblResults: {
      '×': { correct: 20, wrong: 2, timeout: 1, total: 23 },
      '+': { correct: 15, wrong: 2, timeout: 0, total: 17 }
    }
  },
  {
    id: 204,
    name: 'Santiago Morales',
    grade: '4°B',
    score: 7900,
    pct: 82,
    correct: 32,
    wrong: 6,
    timeout: 1,
    streak: 8,
    gameMode: 'online',
    mpGameMode: 'rounds',
    vs: 'Sofía Ramírez',
    date: '18/10/2026',
    time: '12:00',
    complete: true,
    tblResults: {
      '×': { correct: 18, wrong: 4, timeout: 1, total: 23 },
      '+': { correct: 14, wrong: 2, timeout: 0, total: 16 }
    }
  },

  // 11. Modo Operaciones (Step-by-step diagnostic sessions)
  {
    id: 301,
    name: 'Mateo González',
    grade: '5°A',
    score: 8600,
    pct: 94,
    correct: 32,
    wrong: 2,
    timeout: 0,
    streak: 16,
    gameMode: 'operations',
    setupMode: 'operations',
    date: '19/10/2026',
    time: '16:15',
    complete: true,
    tblResults: {
      '×': { correct: 18, wrong: 1, timeout: 0, total: 19 },
      '÷': { correct: 14, wrong: 1, timeout: 0, total: 15 }
    },
    stepDetail: {
      '×': {
        partial: { correct: 28, wrong: 1 },
        carry: { correct: 16, wrong: 1 },
        final_sum: { correct: 14, wrong: 0 }
      },
      '÷': {
        quotient: { correct: 20, wrong: 0 },
        product: { correct: 18, wrong: 1 },
        remainder: { correct: 15, wrong: 0 },
        bring_down: { correct: 12, wrong: 0 }
      }
    }
  },
  {
    id: 302,
    name: 'Diego Navarro',
    grade: '5°B',
    score: 4100,
    pct: 54,
    correct: 19,
    wrong: 16,
    timeout: 0,
    streak: 4,
    gameMode: 'operations',
    setupMode: 'operations',
    date: '18/10/2026',
    time: '14:00',
    complete: true,
    tblResults: {
      '−': { correct: 10, wrong: 8, timeout: 0, total: 18 },
      '×': { correct: 9, wrong: 8, timeout: 0, total: 17 }
    },
    stepDetail: {
      '−': {
        borrow: { correct: 6, wrong: 9 }, // clear error focus in borrowing!
        result: { correct: 12, wrong: 2 }
      },
      '×': {
        partial: { correct: 10, wrong: 4 },
        carry: { correct: 4, wrong: 7 }, // error in carries!
        final_sum: { correct: 8, wrong: 2 }
      }
    }
  },
  {
    id: 303,
    name: 'Sebastián Ramos',
    grade: '3°A',
    score: 3200,
    pct: 42,
    correct: 14,
    wrong: 19,
    timeout: 0,
    streak: 2,
    gameMode: 'operations',
    setupMode: 'operations',
    date: '17/10/2026',
    time: '11:20',
    complete: true,
    tblResults: {
      '+': { correct: 9, wrong: 10, timeout: 0, total: 19 },
      '−': { correct: 5, wrong: 9, timeout: 0, total: 14 }
    },
    stepDetail: {
      '+': {
        carry: { correct: 4, wrong: 8 },
        result: { correct: 12, wrong: 3 }
      },
      '−': {
        borrow: { correct: 3, wrong: 7 },
        result: { correct: 7, wrong: 4 }
      }
    }
  },

  // 12. Pruebas Oficiales (Official Exams & Evaluations)
  {
    id: 401,
    name: 'Mateo González',
    grade: '5°A',
    score: 9900,
    pct: 98,
    correct: 49,
    wrong: 1,
    timeout: 0,
    streak: 30,
    gameMode: 'solo',
    isExam: true,
    testId: 'EVA-2026-OCT-01',
    testTitle: 'Evaluación Trimestral de Multiplicación y División',
    attemptId: 'att-001',
    officialAttemptId: 'off-att-001',
    rankingPublicationId: 'pub-001',
    rewardStatus: 'completed',
    date: '19/10/2026',
    time: '10:00',
    complete: true,
    tblResults: {
      '×': { correct: 30, wrong: 1, timeout: 0, total: 31 },
      '÷': { correct: 19, wrong: 0, timeout: 0, total: 19 }
    },
    tableDetail: {
      '×': {
        '6': { correct: 8, wrong: 0, timeout: 0, total: 8 },
        '7': { correct: 8, wrong: 1, timeout: 0, total: 9 },
        '8': { correct: 7, wrong: 0, timeout: 0, total: 7 },
        '9': { correct: 7, wrong: 0, timeout: 0, total: 7 }
      },
      '÷': {
        '6': { correct: 6, wrong: 0, timeout: 0, total: 6 },
        '7': { correct: 7, wrong: 0, timeout: 0, total: 7 },
        '8': { correct: 6, wrong: 0, timeout: 0, total: 6 }
      }
    },
    questionDetail: {
      '×': [
        { question: '7 × 8', table: 7, b: 8, status: 'correct' },
        { question: '9 × 6', table: 9, b: 6, status: 'correct' },
        { question: '7 × 9', table: 7, b: 9, status: 'wrong' },
        { question: '8 × 8', table: 8, b: 8, status: 'correct' },
        { question: '6 × 7', table: 6, b: 7, status: 'correct' }
      ]
    }
  },
  {
    id: 402,
    name: 'Sofía Ramírez',
    grade: '5°A',
    score: 9300,
    pct: 94,
    correct: 47,
    wrong: 3,
    timeout: 0,
    streak: 22,
    gameMode: 'solo',
    isExam: true,
    testId: 'EVA-2026-OCT-01',
    testTitle: 'Evaluación Trimestral de Multiplicación y División',
    attemptId: 'att-002',
    officialAttemptId: 'off-att-002',
    rankingPublicationId: 'pub-001',
    rewardStatus: 'completed',
    date: '19/10/2026',
    time: '10:00',
    complete: true,
    tblResults: {
      '×': { correct: 28, wrong: 2, timeout: 0, total: 30 },
      '÷': { correct: 19, wrong: 1, timeout: 0, total: 20 }
    },
    tableDetail: {
      '×': {
        '6': { correct: 8, wrong: 0, timeout: 0, total: 8 },
        '7': { correct: 7, wrong: 1, timeout: 0, total: 8 },
        '8': { correct: 7, wrong: 1, timeout: 0, total: 8 },
        '9': { correct: 6, wrong: 0, timeout: 0, total: 6 }
      }
    }
  },
  {
    id: 403,
    name: 'Isabella Vargas',
    grade: '5°B',
    score: 8750,
    pct: 88,
    correct: 44,
    wrong: 6,
    timeout: 0,
    streak: 17,
    gameMode: 'solo',
    isExam: true,
    testId: 'EVA-2026-OCT-01',
    testTitle: 'Evaluación Trimestral de Multiplicación y División',
    attemptId: 'att-003',
    officialAttemptId: 'off-att-003',
    rankingPublicationId: 'pub-001',
    rewardStatus: 'completed',
    date: '19/10/2026',
    time: '10:00',
    complete: true,
    tblResults: {
      '×': { correct: 26, wrong: 4, timeout: 0, total: 30 },
      '÷': { correct: 18, wrong: 2, timeout: 0, total: 20 }
    }
  },
  {
    id: 404,
    name: 'Diego Navarro',
    grade: '5°B',
    score: 6200,
    pct: 64,
    correct: 32,
    wrong: 18,
    timeout: 0,
    streak: 6,
    gameMode: 'solo',
    isExam: true,
    testId: 'EVA-2026-OCT-01',
    testTitle: 'Evaluación Trimestral de Multiplicación y División',
    attemptId: 'att-004',
    officialAttemptId: 'off-att-004',
    rankingPublicationId: 'pub-001',
    rewardStatus: 'pending',
    date: '19/10/2026',
    time: '10:00',
    complete: true,
    tblResults: {
      '×': { correct: 18, wrong: 12, timeout: 0, total: 30 },
      '÷': { correct: 14, wrong: 6, timeout: 0, total: 20 }
    }
  },

  // Another Exam on 15/10/2026
  {
    id: 405,
    name: 'Santiago Morales',
    grade: '4°B',
    score: 8800,
    pct: 90,
    correct: 36,
    wrong: 4,
    timeout: 0,
    streak: 15,
    gameMode: 'solo',
    isExam: true,
    testId: 'EVA-2026-OCT-02',
    testTitle: 'Control Rápido de Sumas y Restas con Llevada',
    date: '15/10/2026',
    time: '09:00',
    complete: true,
    tblResults: {
      '+': { correct: 20, wrong: 1, timeout: 0, total: 21 },
      '−': { correct: 16, wrong: 3, timeout: 0, total: 19 }
    }
  },
  {
    id: 406,
    name: 'Valentina Torres',
    grade: '4°B',
    score: 8200,
    pct: 85,
    correct: 34,
    wrong: 6,
    timeout: 0,
    streak: 12,
    gameMode: 'solo',
    isExam: true,
    testId: 'EVA-2026-OCT-02',
    testTitle: 'Control Rápido de Sumas y Restas con Llevada',
    date: '15/10/2026',
    time: '09:00',
    complete: true,
    tblResults: {
      '+': { correct: 19, wrong: 2, timeout: 0, total: 21 },
      '−': { correct: 15, wrong: 4, timeout: 0, total: 19 }
    }
  }
];
