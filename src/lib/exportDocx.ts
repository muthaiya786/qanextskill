import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {
  buildPaperQrPayload,
  dataUrlToUint8Array,
  generateQrDataUrl,
  getDisplayPaperCode,
} from './qr';
import { getExamCycleMeta } from './rbac';
import type { Paper } from '../types/qapgs';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const DEPT_NAMES: Record<string, string> = {
  IT: 'Department of Information Technology',
  CS: 'Department of Computer Science',
  CM: 'Department of Commerce',
  MA: 'Department of Mathematics',
  LN: 'Department of Languages (Common)',
};

function detectImageType(dataUrl: string): 'png' | 'jpg' | 'gif' | 'bmp' {
  if (dataUrl.startsWith('data:image/png')) return 'png';
  if (dataUrl.startsWith('data:image/gif')) return 'gif';
  if (dataUrl.startsWith('data:image/bmp')) return 'bmp';
  return 'jpg';
}

export async function exportPaperToDocx(
  paper: Paper,
  mode: 'question_paper' | 'answer_key' | 'combined'
): Promise<void> {
  const children: Array<Paragraph | Table> = [];
  const deptLabel = DEPT_NAMES[paper.deptCode] || `Department of ${paper.deptCode}`;
  const paperCode = getDisplayPaperCode(paper);
  const qrPayload = paper.qrPayload || buildPaperQrPayload(paper);

  let qrBytes: Uint8Array | null = null;
  try {
    const qrDataUrl = await generateQrDataUrl(qrPayload, 160);
    qrBytes = dataUrlToUint8Array(qrDataUrl);
  } catch {
    qrBytes = null;
  }

  // Top Header Strip with QR + Blind Paper Code & Reg No Box (No Set A/B/C shown!)
  const headerTopRow = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            borders: {
              top: { style: BorderStyle.NONE, size: 0 },
              bottom: { style: BorderStyle.NONE, size: 0 },
              left: { style: BorderStyle.NONE, size: 0 },
              right: { style: BorderStyle.NONE, size: 0 },
            },
            children: [
              new Paragraph({
                children: [
                  ...(qrBytes
                    ? [
                        new ImageRun({
                          data: qrBytes,
                          transformation: { width: 56, height: 56 },
                          type: 'png',
                        }),
                        new TextRun({ text: '   ' }),
                      ]
                    : []),
                  new TextRun({
                    text: `Paper Code: ${paperCode}`,
                    bold: true,
                    size: 20,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4 },
              bottom: { style: BorderStyle.SINGLE, size: 4 },
              left: { style: BorderStyle.SINGLE, size: 4 },
              right: { style: BorderStyle.SINGLE, size: 4 },
            },
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: 'Reg. No: [ _ _ _ _ _ _ _ _ _ ]',
                    bold: true,
                    size: 20,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  children.push(
    headerTopRow,
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 120 },
      children: [
        new TextRun({
          text: 'HINDUSTAN COLLEGE OF ARTS & SCIENCE',
          bold: true,
          size: 28,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: `${deptLabel} (${paper.syllabusCode || paper.subjectCode})`,
          bold: true,
          size: 22,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 180 },
      children: [
        new TextRun({
          text: `${getExamCycleMeta(paper.examType).label.toUpperCase()} — ${paper.examMonthYear}`,
          bold: true,
          size: 22,
        }),
      ],
    })
  );

  if (mode === 'answer_key') {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 180 },
        children: [
          new TextRun({
            text: `EXAMINER ANSWER KEY & MARKING SCHEME — CODE ${paperCode}`,
            bold: true,
            size: 22,
          }),
        ],
      })
    );
  }

  const metaTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4 },
              bottom: { style: BorderStyle.SINGLE, size: 4 },
              left: { style: BorderStyle.SINGLE, size: 4 },
              right: { style: BorderStyle.SINGLE, size: 4 },
            },
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: 'Subject: ', bold: true }),
                  new TextRun(`${paper.subjectCode} — ${paper.subjectName}`),
                ],
              }),
            ],
          }),
          new TableCell({
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4 },
              bottom: { style: BorderStyle.SINGLE, size: 4 },
              left: { style: BorderStyle.SINGLE, size: 4 },
              right: { style: BorderStyle.SINGLE, size: 4 },
            },
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: 'Programme: ', bold: true }),
                  new TextRun(`${paper.degree} (${paper.programme}) · Sem ${paper.semester}`),
                ],
              }),
            ],
          }),
        ],
      }),
      new TableRow({
        children: [
          new TableCell({
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4 },
              bottom: { style: BorderStyle.SINGLE, size: 4 },
              left: { style: BorderStyle.SINGLE, size: 4 },
              right: { style: BorderStyle.SINGLE, size: 4 },
            },
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: 'Time: ', bold: true }),
                  new TextRun(paper.duration),
                ],
              }),
            ],
          }),
          new TableCell({
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4 },
              bottom: { style: BorderStyle.SINGLE, size: 4 },
              left: { style: BorderStyle.SINGLE, size: 4 },
              right: { style: BorderStyle.SINGLE, size: 4 },
            },
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: 'Maximum Marks: ', bold: true }),
                  new TextRun(`${paper.maxMarks}`),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  children.push(metaTable);

  if (mode !== 'answer_key' && paper.instructions.length > 0) {
    children.push(
      new Paragraph({
        spacing: { before: 180, after: 80 },
        children: [new TextRun({ text: 'Instructions to Candidates:', bold: true })],
      })
    );
    for (const instr of paper.instructions) {
      children.push(
        new Paragraph({
          text: `• ${instr}`,
          spacing: { after: 40 },
        })
      );
    }
  }

  if (mode === 'question_paper' || mode === 'combined') {
    for (const sec of paper.sections) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_3,
          alignment: AlignmentType.CENTER,
          spacing: { before: 240, after: 120 },
          children: [
            new TextRun({
              text: `PART ${sec.part} — ${sec.label} (${sec.questionsToAnswer} × ${sec.marksEach} = ${sec.totalMarks} Marks)`,
              bold: true,
            }),
          ],
        })
      );

      for (const q of sec.questions) {
        if (q.isOrAlternative) {
          children.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 40, after: 40 },
              children: [new TextRun({ text: '(OR)', bold: true })],
            })
          );
        }
        const prefix = q.subLabel ? `${q.questionNo} (${q.subLabel})` : q.questionNo;
        children.push(
          new Paragraph({
            spacing: { before: 80, after: 60 },
            children: [
              new TextRun({ text: `${prefix}. `, bold: true }),
              new TextRun(q.questionText),
              new TextRun({ text: `   [${q.coCode} · ${q.bloomLevel} · ${q.marks}M]`, italics: true, size: 18 }),
            ],
          })
        );

        if (q.equationLatex) {
          children.push(
            new Paragraph({
              spacing: { after: 60 },
              children: [new TextRun({ text: `   ${q.equationLatex}`, italics: true, size: 20 })],
            })
          );
        }

        if (q.diagramImage) {
          const imgBytes = dataUrlToUint8Array(q.diagramImage);
          if (imgBytes) {
            children.push(
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40, after: 40 },
                children: [
                  new ImageRun({
                    data: imgBytes,
                    transformation: { width: 280, height: 170 },
                    type: detectImageType(q.diagramImage),
                  }),
                ],
              })
            );
          }
        }
        if (q.diagramNote) {
          children.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 60 },
              children: [new TextRun({ text: `Figure: ${q.diagramNote}`, italics: true, size: 18 })],
            })
          );
        }

        if (q.mcqOptions && q.mcqOptions.length > 0) {
          const letters = ['A', 'B', 'C', 'D'];
          children.push(
            new Paragraph({
              spacing: { after: 60 },
              children: [
                new TextRun(
                  q.mcqOptions.map((opt, idx) => `(${letters[idx] || idx + 1}) ${opt}`).join('    ')
                ),
              ],
            })
          );
        }
      }
    }
  }

  if (mode === 'answer_key' || mode === 'combined') {
    if (mode === 'combined') {
      children.push(
        new Paragraph({
          pageBreakBefore: true,
          alignment: AlignmentType.CENTER,
          spacing: { after: 160 },
          children: [
            new TextRun({
              text: `ANSWER KEY & MARKING SCHEME — ${paper.subjectCode} (Code: ${paperCode})`,
              bold: true,
              size: 24,
            }),
          ],
        })
      );
    }

    for (const sec of paper.sections) {
      children.push(
        new Paragraph({
          spacing: { before: 200, after: 80 },
          children: [new TextRun({ text: `PART ${sec.part} — Answer Key`, bold: true, size: 22 })],
        })
      );
      for (const q of sec.questions) {
        const prefix = q.subLabel ? `${q.questionNo} (${q.subLabel})` : q.questionNo;
        children.push(
          new Paragraph({
            spacing: { before: 100, after: 40 },
            children: [
              new TextRun({ text: `${prefix} [${q.marks} Marks]: `, bold: true }),
              new TextRun(q.modelAnswer || 'Refer marking points below.'),
            ],
          })
        );
        if (q.markSplit && q.markSplit.length > 0) {
          for (const ms of q.markSplit) {
            children.push(
              new Paragraph({
                spacing: { after: 20 },
                children: [
                  new TextRun({ text: `   • ${ms.point} `, size: 20 }),
                  new TextRun({ text: `(${ms.marks}M)`, bold: true, size: 20 }),
                ],
              })
            );
          }
        }
      }
    }
  }

  const doc = new Document({
    sections: [{ children }],
  });

  const blob = await Packer.toBlob(doc);
  const safeCode = paper.subjectCode.replace(/[^a-zA-Z0-9_-]/g, '');
  const safePaperCode = paperCode.replace(/[^a-zA-Z0-9_-]/g, '');
  const suffix =
    mode === 'question_paper'
      ? 'QuestionPaper'
      : mode === 'answer_key'
        ? 'AnswerKey'
        : 'ExaminerPack';
  downloadBlob(blob, `${safeCode}_${safePaperCode}_${suffix}.docx`);
}
