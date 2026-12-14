import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'hindustan-it-qapgs' });
  });

  // 1. AI Question + Model Answer + Mark-Split Generator
  app.post('/api/ai/generate-questions', async (req, res) => {
    try {
      const {
        subjectCode,
        subjectName,
        programme,
        semester,
        unitNo,
        unitTitle,
        topics,
        coCode,
        coDescription,
        questionType,
        marks,
        difficulty,
        bloomLevel,
        count = 3,
      } = req.body ?? {};

      if (!subjectCode || !subjectName || !unitTitle || !questionType || !marks) {
        res.status(400).json({ error: 'Missing required subject, unit, questionType, or marks parameters.' });
        return;
      }

      const safeCount = Math.min(Math.max(Number(count) || 1, 1), 6);
      const ai = getGeminiClient();

      const prompt = `You are a senior university professor at Hindustan College.
Generate ${safeCount} high-quality, original academic exam question(s) with complete model answers and marking schemes.
If the subject is Tamil or Hindi, write the questionText, options, and modelAnswer in that exact script using clean Unicode. If Mathematics, use standard Unicode mathematical symbols (∫, ∑, λ, ∈, etc.).

Course Context:
- Subject: ${subjectCode} - ${subjectName} (${programme || 'UG'}, Semester ${semester || 3})
- Unit ${unitNo || 1}: ${unitTitle}
- Topics covered: ${topics || unitTitle}
- Course Outcome: ${coCode || 'CO1'} (${coDescription || 'Apply core concepts'})
- Question Type: ${questionType}
- Marks per Question: ${marks}
- Difficulty Level: ${difficulty || 'Medium'}
- Target Bloom's Taxonomy Level: ${bloomLevel || 'Understand'}

Requirements:
1. Ensure questions align strictly with university curriculum rigor and Bloom's level "${bloomLevel || 'Understand'}".
2. If Question Type is MCQ, provide exactly 4 options in mcqOptions and set correctOption to the exact matching option text. Otherwise leave mcqOptions empty [].
3. Provide a clear, thorough modelAnswer suitable for an examiner's answer key.
4. Provide markSplit as key evaluation points whose marks sum to exactly ${marks}.
5. Provide a realistic textbook or standard academic reference string.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                topic: { type: Type.STRING, description: 'Specific sub-topic within the unit' },
                questionText: { type: Type.STRING, description: 'Complete exam-ready question prompt' },
                mcqOptions: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Four MCQ choices if MCQ, else empty array',
                },
                correctOption: { type: Type.STRING, description: 'Correct MCQ choice if MCQ, else empty string' },
                modelAnswer: { type: Type.STRING, description: 'Detailed examiner model answer' },
                markSplit: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      point: { type: Type.STRING },
                      marks: { type: Type.INTEGER },
                    },
                    required: ['point', 'marks'],
                  },
                },
                alternativeAnswers: { type: Type.STRING, description: 'Acceptable alternative approaches or keywords' },
                reference: { type: Type.STRING, description: 'Standard textbook reference and chapter' },
              },
              required: ['topic', 'questionText', 'mcqOptions', 'correctOption', 'modelAnswer', 'markSplit', 'alternativeAnswers', 'reference'],
            },
          },
        },
      });

      const rawText = (response.text ?? '[]').trim();
      const generated = JSON.parse(rawText);
      res.json({ questions: generated });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate questions with AI.';
      console.error('AI generate-questions error:', message);
      res.status(500).json({ error: message });
    }
  });

  // 2. AI Auto-Tagger (Bloom's Level, Difficulty, CO Mapping, Cross-Department Duplicate Check & Model Answer Draft)
  app.post('/api/ai/analyze-question', async (req, res) => {
    try {
      const { questionText, marks, subjectName, courseOutcomes, existingQuestions } = req.body ?? {};
      if (!questionText || typeof questionText !== 'string' || questionText.trim().length < 5) {
        res.status(400).json({ error: 'Please provide valid questionText (at least 5 characters).' });
        return;
      }

      const ai = getGeminiClient();
      const coList = Array.isArray(courseOutcomes)
        ? courseOutcomes.map((c: { code: string; description: string }) => `${c.code}: ${c.description}`).join('\n')
        : 'CO1-CO5 standard course outcomes';

      const sampleExisting = Array.isArray(existingQuestions)
        ? existingQuestions
            .slice(0, 40)
            .map((q: { id: string; subjectCode?: string; deptCode?: string; questionText: string }) =>
              `[${q.deptCode || ''}:${q.subjectCode || q.id}] ${q.questionText}`
            )
            .join('\n')
        : '';

      const prompt = `Analyze this Hindustan College exam question for ${subjectName || 'Academic Course'} (${marks || 2} marks):
Question: "${questionText}"

Course Outcomes:
${coList}

Existing Questions Across Departments (check for semantic duplication):
${sampleExisting || 'None provided'}

Return:
- bloomLevel: one of Remember, Understand, Apply, Analyze, Evaluate, Create
- difficulty: one of Easy, Medium, Hard
- coCode: best matching CO (CO1, CO2, CO3, CO4, or CO5)
- rationale: concise 1-sentence justification for the Bloom's and CO tags
- isNearDuplicate: true if semantically very similar to any existing question above (even in another subject/department)
- duplicateReason: explanation citing the matching question if near-duplicate, otherwise empty string
- suggestedModelAnswer: concise, accurate model answer
- suggestedMarkSplit: array of { point, marks } summing to ${Number(marks) || 2}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              bloomLevel: { type: Type.STRING },
              difficulty: { type: Type.STRING },
              coCode: { type: Type.STRING },
              rationale: { type: Type.STRING },
              isNearDuplicate: { type: Type.BOOLEAN },
              duplicateReason: { type: Type.STRING },
              suggestedModelAnswer: { type: Type.STRING },
              suggestedMarkSplit: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    point: { type: Type.STRING },
                    marks: { type: Type.INTEGER },
                  },
                  required: ['point', 'marks'],
                },
              },
            },
            required: [
              'bloomLevel',
              'difficulty',
              'coCode',
              'rationale',
              'isNearDuplicate',
              'duplicateReason',
              'suggestedModelAnswer',
              'suggestedMarkSplit',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      res.json(JSON.parse(rawText));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to analyze question.';
      console.error('AI analyze-question error:', message);
      res.status(500).json({ error: message });
    }
  });

  // 3. AI Paper Quality & Balance Critique
  app.post('/api/ai/review-paper', async (req, res) => {
    try {
      const { subjectName, examType, maxMarks, sections } = req.body ?? {};
      if (!subjectName || !Array.isArray(sections)) {
        res.status(400).json({ error: 'Missing paper structure for AI review.' });
        return;
      }

      const ai = getGeminiClient();
      const summary = sections
        .map(
          (sec: { part: string; label: string; questions: Array<{ unitNo: number; marks: number; bloomLevel: string; difficulty: string; coCode: string; questionText: string }> }) =>
            `Part ${sec.part} (${sec.label}):\n` +
            sec.questions
              .map((q, idx) => `  ${idx + 1}. [U${q.unitNo} | ${q.marks}M | ${q.difficulty} | ${q.bloomLevel} | ${q.coCode}] ${q.questionText}`)
              .join('\n')
        )
        .join('\n\n');

      const prompt = `Act as an Academic Scrutiny & NBA/NAAC Audit Reviewer for Hindustan College.
Review this ${examType || 'Semester Exam'} question paper for "${subjectName}" (Max Marks: ${maxMarks}):

${summary}

Provide:
1. overallVerdict: short academic assessment (2 sentences)
2. strengths: 2-3 concise bullet points
3. improvements: 2-3 specific actionable recommendations (e.g., unit balance, higher-order Bloom's coverage, ambiguity fixes)`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallVerdict: { type: Type.STRING },
              strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['overallVerdict', 'strengths', 'improvements'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      res.json(JSON.parse(rawText));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to review paper.';
      console.error('AI review-paper error:', message);
      res.status(500).json({ error: message });
    }
  });

  // 4. AI Blueprint Gap Advisor (explains why a blueprint cannot be met & exact steps to close shortfalls)
  app.post('/api/ai/explain-gap', async (req, res) => {
    try {
      const { subjectCode, subjectName, setCode, gaps } = req.body ?? {};
      if (!subjectCode || !Array.isArray(gaps) || gaps.length === 0) {
        res.status(400).json({ error: 'Provide subjectCode and non-empty gaps array.' });
        return;
      }

      const ai = getGeminiClient();
      const gapLines = gaps
        .map(
          (g: { part: string; questionType: string; marksEach: number; required: number; available: number; missing: number }) =>
            `- Part ${g.part}: needs ${g.required} ${g.questionType} (${g.marksEach}M) questions, only ${g.available} unused approved found (shortfall: ${g.missing})`
        )
        .join('\n');

      const prompt = `You are an examination advisor at Hindustan College.
A faculty member tried to generate ${setCode || 'Set A'} for ${subjectCode} (${subjectName || ''}) and hit question bank shortfalls:
${gapLines}

Write a clear, helpful, plain-language explanation telling the educator:
1. summary: Why the blueprint cannot be completed right now (1-2 sentences).
2. stepsToFix: 2-4 concrete actions (e.g., approve submitted questions, add X questions of Y marks in Unit Z, or use AI Fill Missing Questions).`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              stepsToFix: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['summary', 'stepsToFix'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      res.json(JSON.parse(rawText));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to explain blueprint gap.';
      console.error('AI explain-gap error:', message);
      res.status(500).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Hindustan IT QAPGS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
