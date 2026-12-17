import {
  AcademicDocument,
  AcademicMetadata,
  CoverTheme,
  DocumentSection,
  PricingPlan,
  TaskCategory,
} from '../types';

export const DEFAULT_LAB_SECTIONS: string[] = [
  'Objectives',
  'Theory & Formulae',
  'Apparatus & Requirements',
  'Procedure & Methodology',
  'Observation Data & Calculations',
  'Discussion & Result Analysis',
  'Conclusion',
];

export const DEFAULT_ASSIGNMENT_SECTIONS: string[] = [
  'Introduction',
  'Key Theoretical Concepts',
  'Comparative Analysis & Main Discussion',
  'Practical Applications',
  'Conclusion',
];

export const COVER_THEME_META: Record<
  CoverTheme,
  { label: string; discipline: string; description: string }
> = {
  tech_cs: {
    label: 'Tech & Computer Science',
    discipline: 'Engineering / Computing',
    description: 'Precision circuit grid and monospace technical header.',
  },
  natural_sciences: {
    label: 'Natural Sciences & Chemistry',
    discipline: 'Physics / Biology / Chem',
    description: 'Hexagonal molecular geometry and experimental header.',
  },
  business_corp: {
    label: 'Business & Corporate',
    discipline: 'Economics / Management',
    description: 'Executive double-ruled margins and clean hierarchy.',
  },
  classic_academic: {
    label: 'Standard Classic Academic',
    discipline: 'Humanities / General',
    description: 'Formal university crest alignment and serif typography.',
  },
};

export const DEFAULT_PRICING_PLANS: PricingPlan[] = [
  {
    id: 'free',
    name: 'Free Preview',
    subtitle: 'For drafting outlines and reviewing live A4 layout',
    priceUsd: 0,
    billingCycle: 'free',
    monthlyQuota: 2,
    features: [
      'AI section drafting & metadata auto-inference',
      'Live A4 preview with preview watermark',
      'KaTeX math rendering & Markdown export',
    ],
    isActive: true,
  },
  {
    id: 'single_pass',
    name: 'Single Document Pass',
    subtitle: 'For one submission-ready assignment or lab report',
    priceUsd: 2.99,
    billingCycle: 'one_time',
    monthlyQuota: 1,
    features: [
      'Unlocks clean PDF, DOCX, LaTeX & Markdown export',
      'Removes preview watermark permanently for 1 report',
      'Full Tone & Anti-Plagiarism Rewriter access',
    ],
    isActive: true,
  },
  {
    id: 'student_pro',
    name: 'Monthly Student Pro',
    subtitle: 'For active researchers and semester-long coursework',
    priceUsd: 9.99,
    billingCycle: 'monthly',
    monthlyQuota: 40,
    features: [
      'Unlimited watermark-free PDF, DOCX & LaTeX exports',
      '40 full multi-modal AI report generations per month',
      'Priority Anti-AI Burstiness & Citation Generator',
    ],
    isActive: true,
  },
];

export function createSectionId(): string {
  return 'sec_' + Math.random().toString(36).slice(2, 10);
}

export function createDocId(): string {
  return 'doc_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

export function buildPipelineSections(
  category: TaskCategory,
  customTitles?: string[]
): DocumentSection[] {
  const titles =
    customTitles && customTitles.length > 0
      ? customTitles
      : category === 'lab_report'
      ? DEFAULT_LAB_SECTIONS
      : DEFAULT_ASSIGNMENT_SECTIONS;

  return titles.map((title, idx) => ({
    id: createSectionId(),
    title,
    content: '',
    order: idx,
  }));
}

export function createInitialMetadata(category: TaskCategory): AcademicMetadata {
  const today = new Date().toISOString().slice(0, 10);
  if (category === 'lab_report') {
    return {
      institution: 'University of Information Technology & Sciences',
      courseName: 'Digital Logic & Microprocessor Interfacing',
      courseCode: 'CSE-312',
      title: 'Design and Verification of Combinational Arithmetic Logic Circuits',
      experimentNo: 'Experiment No. 04',
      instructorName: 'Dr. Rafiqul Islam',
      instructorDesignation: 'Associate Professor, Dept. of CSE',
      studentName: 'Jahid Hassan',
      studentId: '2114551010',
      department: 'Computer Science & Engineering',
      sectionBatch: 'Batch 52 · Section A',
      submissionDate: today,
    };
  }
  return {
    institution: 'University of Information Technology & Sciences',
    courseName: 'Distributed Systems & Cloud Architecture',
    courseCode: 'CSE-421',
    title: 'Consensus Protocols in Fault-Tolerant Distributed Databases',
    experimentNo: '',
    instructorName: 'Prof. Nadia Rahman',
    instructorDesignation: 'Professor, Dept. of CSE',
    studentName: 'Jahid Hassan',
    studentId: '2114551010',
    department: 'Computer Science & Engineering',
    sectionBatch: 'Batch 52 · Section A',
    submissionDate: today,
  };
}

export function createNewDocument(
  ownerId: string,
  category: TaskCategory = 'lab_report',
  unlockedExport = false
): AcademicDocument {
  const sections: DocumentSection[] =
    category === 'lab_report'
      ? [
          {
            id: createSectionId(),
            title: 'Objectives',
            content:
              '1. To design, simulate, and verify a 4-bit combinational Arithmetic Logic Unit (ALU) capable of executing binary addition, subtraction, and bitwise logical operations.\n2. To analyze propagation delay $t_{pd}$ across cascaded full-adder stages and compare experimental truth-table outputs against theoretical Boolean expressions.',
            order: 0,
          },
          {
            id: createSectionId(),
            title: 'Theory & Formulae',
            content:
              'A combinational full adder computes the arithmetic sum $S_i$ and carry-out $C_{i+1}$ from two operand bits $A_i, B_i$ and an incoming carry $C_i$. The canonical Boolean equations governing each bit slice are:\n\n$$S_i = A_i \\oplus B_i \\oplus C_i$$\n\n$$C_{i+1} = (A_i \\cdot B_i) + C_i (A_i \\oplus B_i)$$\n\nIn a ripple-carry topology of width $n = 4$, worst-case carry propagation delay scales linearly with stage depth: $t_{\\text{total}} = n \\cdot t_{\\text{carry}}$.',
            order: 1,
          },
          {
            id: createSectionId(),
            title: 'Apparatus & Requirements',
            content:
              '- 74LS83 4-Bit Binary Full Adder IC (1 unit)\n- 74LS86 Quad 2-Input XOR Gate IC (1 unit)\n- Regulated +5V DC Power Supply & Digital Breadboard Trainer\n- Logic Probe and 8-Channel Oscilloscope',
            order: 2,
          },
          {
            id: createSectionId(),
            title: 'Procedure & Methodology',
            content:
              'Verify pin continuity and supply rails ($V_{CC} = +5.0\\,\\text{V}$, $\\text{GND} = 0\\,\\text{V}$) before inserting integrated circuits. Wire the mode control input $M$ to the XOR inverter bank so that $M = 0$ performs $A + B$ and $M = 1$ executes two\'s complement subtraction $A + \\overline{B} + 1$. Record logic states across 8 representative input vectors.',
            order: 3,
          },
          {
            id: createSectionId(),
            title: 'Observation Data & Calculations',
            content:
              '| Mode ($M$) | Input $A$ | Input $B$ | Expected Output | Measured Output | Status |\n| :--- | :--- | :--- | :--- | :--- | :--- |\n| 0 (Add) | 0101 (5) | 0011 (3) | 1000 (8) | 1000 | Nominal |\n| 0 (Add) | 1010 (10) | 0110 (6) | 10000 (16) | 10000 | Carry Flag |\n| 1 (Sub) | 1001 (9) | 0100 (4) | 0101 (5) | 0101 | Nominal |\n| 1 (Sub) | 0111 (7) | 0111 (7) | 0000 (0) | 0000 | Zero Flag |',
            order: 4,
          },
          {
            id: createSectionId(),
            title: 'Discussion & Result Analysis',
            content:
              'Measured logic transitions matched theoretical Boolean derivations across all test vectors with zero static hazard glitches. The observed ripple carry delay of $28.4\\,\\text{ns}$ aligns closely with the 74LS83 datasheet typical specification.',
            order: 5,
          },
          {
            id: createSectionId(),
            title: 'Conclusion',
            content:
              'The 4-bit combinational ALU circuit was successfully implemented and verified. Two\'s complement subtraction via controlled XOR inversion eliminates dedicated subtractor hardware while maintaining predictable propagation timing.',
            order: 6,
          },
        ]
      : buildPipelineSections('assignment');

  const wordCount = sections.reduce(
    (acc, s) => acc + (s.content.trim() ? s.content.trim().split(/\s+/).length : 0),
    0
  );

  return {
    id: createDocId(),
    ownerId,
    category,
    coverTheme: category === 'lab_report' ? 'tech_cs' : 'classic_academic',
    status: 'in_progress',
    unlockedExport,
    fontFamily: 'serif',
    citationStyle: 'IEEE',
    burstinessLevel: 65,
    metadata: createInitialMetadata(category),
    sections,
    references: [
      '[1] M. M. Mano and M. D. Ciletti, Digital Design: With an Introduction to the Verilog HDL, 6th ed. Pearson, 2018.',
      '[2] J. L. Hennessy and D. A. Patterson, Computer Architecture: A Quantitative Approach, 6th ed. Morgan Kaufmann, 2019.',
    ],
    wordCount,
    tokensUsed: 0,
    updatedAtIso: new Date().toISOString(),
  };
}
