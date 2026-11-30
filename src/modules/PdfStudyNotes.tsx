import { useRef, useState } from 'react';
import {
  FileUp,
  FileText,
  Loader2,
  BookMarked,
  Download,
  Printer,
  ChevronDown,
  ChevronUp,
  Sparkles,
  AlertTriangle,
  X,
} from 'lucide-react';
import type { Language, PdfStudyNotesResult } from '../types';
import { ReadAloudButton } from '../components/ReadAloudButton';
import {
  compressFileForUpload,
  MAX_UPLOAD_IMAGE_WIDTH,
  UPLOAD_JPEG_QUALITY,
} from '../utils/imageCompression';

interface PdfStudyNotesProps {
  lang: Language;
}

const DEMO_CHAPTER_TEXT = `Chapter: Life Processes — Photosynthesis & Respiration (Class 10 Science)

1. Autotrophic Nutrition & Photosynthesis:
Green plants prepare their own food using sunlight, chlorophyll, carbon dioxide (CO2), and water (H2O). This process is called photosynthesis.
Equation: 6CO2 + 12H2O --(Sunlight / Chlorophyll)--> C6H12O6 (Glucose) + 6O2 + 6H2O.
Three main events occur during photosynthesis:
- Absorption of light energy by chlorophyll in chloroplasts.
- Conversion of light energy to chemical energy and splitting of water molecules into hydrogen and oxygen.
- Reduction of carbon dioxide to carbohydrates (glucose).
Excess glucose is stored in plants in the form of starch.

2. Stomata and Guard Cells:
Stomata are tiny pores on the surface of leaves responsible for gaseous exchange (CO2 intake and O2 release) and transpiration. Opening and closing of stomatal pores is regulated by guard cells: when water flows into guard cells, they swell and open the pore; when they lose water, they shrink and close the pore.

3. Cellular Respiration (Aerobic vs Anaerobic):
- First step in cytoplasm: Glucose (6-carbon) breaks down into Pyruvate (3-carbon) + energy.
- Aerobic respiration (in mitochondria, with oxygen): Pyruvate breaks down into CO2 + H2O + large energy (38 ATP).
- Anaerobic respiration in yeast (fermentation, no oxygen): Pyruvate -> Ethanol + CO2 + small energy (2 ATP).
- Lack of oxygen in human muscle cells during heavy exercise: Pyruvate -> Lactic Acid + energy (causes muscle cramps).

4. Human Transport System:
The heart is a four-chambered muscular organ (left/right atria and left/right ventricles) that keeps oxygenated and deoxygenated blood separate via double circulation, ensuring efficient oxygen supply for high energy needs.`;

export function PdfStudyNotes({ lang }: PdfStudyNotesProps) {
  const isOr = lang === 'or';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fileData, setFileData] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rawText, setRawText] = useState('');
  const [depth, setDepth] = useState<'quick' | 'comprehensive' | 'exam'>('comprehensive');
  const [focusArea, setFocusArea] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PdfStudyNotesResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openQuestionIdx, setOpenQuestionIdx] = useState<Record<number, boolean>>({});

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setResult(null);

    // 18 MB safe limit for base64 JSON upload
    if (file.size > 18 * 1024 * 1024) {
      setError(
        isOr
          ? 'ଫାଇଲ୍ ଆକାର 18 MB ରୁ କମ୍ ହେବା ଉଚିତ୍।'
          : 'Please upload a PDF or document smaller than 18 MB.'
      );
      return;
    }

    try {
      if (file.type.startsWith('image/')) {
        const compressed = await compressFileForUpload(
          file,
          MAX_UPLOAD_IMAGE_WIDTH,
          UPLOAD_JPEG_QUALITY
        );
        setFileData(compressed);
        setFileName(file.name);
        return;
      }

      if (file.type === 'text/plain' || file.name.endsWith('.txt') || file.name.endsWith('.md')) {
        const text = await file.text();
        setRawText(text);
        setFileData(null);
        setFileName(file.name);
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setFileData(reader.result);
          setFileName(file.name);
        }
      };
      reader.readAsDataURL(file);
    } catch {
      setError(
        isOr ? 'ଫାଇଲ୍ ପଢ଼ିବାରେ ଅସୁବିଧା ହେଲା।' : 'Could not read the selected file.'
      );
    }
  };

  const handleLoadDemoChapter = () => {
    setFileData(null);
    setFileName('Class10_Life_Processes_Sample.txt');
    setRawText(DEMO_CHAPTER_TEXT);
    setFocusArea('');
    setResult(null);
    setError(null);
  };

  const handleGenerate = async () => {
    if (!fileData && !rawText.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setOpenQuestionIdx({});

    try {
      const resp = await fetch('/api/learner/pdf-notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileData,
          fileName,
          rawText: rawText.trim(),
          depth,
          focusArea: focusArea.trim(),
          lang,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not generate study notes.');
      }
      setResult(data as PdfStudyNotesResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to extract study notes.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadNotes = () => {
    if (!result) return;
    const lines: string[] = [
      `# ${result.title}`,
      `${result.subject} | ${result.estimatedReadTime}`,
      '',
      '## Executive Summary',
      result.executiveSummary,
      '',
      '## Key Definitions',
      ...result.keyDefinitions.map(
        (d) => `- **${d.term}**: ${d.definition}\n  Example: ${d.example}`
      ),
      '',
      '## Structured Study Notes',
      ...result.structuredSections.flatMap((sec) => [
        `### ${sec.heading}`,
        `Key Takeaway: ${sec.keyTakeaway}`,
        ...sec.bulletPoints.map((b) => `- ${b}`),
        '',
      ]),
      '## Important Formulas & Key Facts',
      ...result.importantFormulasOrFacts.map((f) => `- ${f}`),
      '',
      '## Self-Check Revision Questions',
      ...result.revisionQuestions.flatMap((q, i) => [
        `Q${i + 1}. ${q.question}`,
        `Ans: ${q.answer}`,
        '',
      ]),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${result.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'study-notes'}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {/* Input Panel (Hidden when printing notes) */}
      <section className="no-print print:hidden rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-slate-950">
              {isOr ? 'PDF ରୁ ଅଧ୍ୟୟନ ନୋଟ୍ସ ନିର୍ମାତା' : 'PDF to Study Notes Generator'}
            </h2>
            <p className="text-sm text-slate-600 max-w-3xl">
              {isOr
                ? 'ଅଧ୍ୟୟନ PDF, ଡକ୍ୟୁମେଣ୍ଟ୍ (.txt/.md) କିମ୍ବା ବହି ପୃଷ୍ଠାର ଫଟୋ ଅପଲୋଡ୍ କରନ୍ତୁ — AI ମୁଖ୍ୟ ସଂଜ୍ଞା, ସାରାଂଶ, ବିଷୟଭିତ୍ତିକ ପଏଣ୍ଟ ଓ ଅଭ୍ୟାସ ପ୍ରଶ୍ନ ପ୍ରସ୍ତୁତ କରିବ।'
                : 'Upload any study PDF, text document, or textbook page photo to automatically extract comprehensive study notes with key definitions, summaries, formulas, and revision Q&A.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLoadDemoChapter}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap cursor-pointer self-start"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isOr ? 'ନମୁନା ଅଧ୍ୟାୟ ଲୋଡ୍ କରନ୍ତୁ' : 'Load Demo Chapter'}</span>
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.txt,.md,image/*"
          onChange={handleFileSelect}
          className="hidden"
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* File Drop / Picker */}
          <div className="lg:col-span-5 space-y-3">
            <label className="block text-xs font-bold text-slate-700">
              {isOr ? 'PDF / ଡକ୍ୟୁମେଣ୍ଟ୍ ଅପଲୋଡ୍ କରନ୍ତୁ' : 'Upload Study PDF or Document'}
            </label>

            {fileName ? (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-8 h-8 text-emerald-800 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-950 truncate">{fileName}</p>
                    <p className="text-xs text-emerald-900">
                      {fileData
                        ? isOr
                          ? 'PDF/ଫାଇଲ୍ ବିଶ୍ଳେଷଣ ପାଇଁ ପ୍ରସ୍ତୁତ'
                          : 'Document ready for extraction'
                        : isOr
                        ? 'ଟେକ୍ସଟ୍ ଲୋଡ୍ ହୋଇଛି'
                        : 'Text extracted & ready'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFileData(null);
                    setFileName(null);
                  }}
                  aria-label="Remove uploaded document"
                  className="p-2 rounded-lg text-slate-600 hover:text-red-700 hover:bg-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 hover:border-emerald-600 hover:bg-emerald-50/30 transition-colors p-6 text-center space-y-2 cursor-pointer"
              >
                <FileUp className="w-8 h-8 text-emerald-800 mx-auto" />
                <p className="text-sm font-bold text-slate-900">
                  {isOr ? 'PDF, TXT କିମ୍ବା ଫଟୋ ବାଛନ୍ତୁ' : 'Choose PDF, TXT, MD, or Page Image'}
                </p>
                <p className="text-xs text-slate-500">
                  {isOr ? 'ସର୍ବାଧିକ 18 MB · ସିଧାସଳଖ PDF ପଠନ' : 'Up to 18 MB · Native multi-page PDF reading'}
                </p>
              </button>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ନୋଟ୍ସ ଶୈଳୀ (Depth)' : 'Study Note Depth'}
                </label>
                <select
                  value={depth}
                  onChange={(e) => setDepth(e.target.value as 'quick' | 'comprehensive' | 'exam')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900"
                >
                  <option value="comprehensive">
                    {isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ ଅଧ୍ୟୟନ ନୋଟ୍ସ' : 'Comprehensive Notes'}
                  </option>
                  <option value="quick">
                    {isOr ? 'ଦ୍ରୁତ ପୁନରାବୃତ୍ତି (Quick Revision)' : 'Quick 5-Min Revision'}
                  </option>
                  <option value="exam">
                    {isOr ? 'ପରୀକ୍ଷା ସ୍ପେଶାଲ୍ (Exam Booster)' : 'Exam Booster Focus'}
                  </option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ବିଶେଷ ଧ୍ୟାନ (ବୈକଳ୍ପିକ)' : 'Focus Topic (Optional)'}
                </label>
                <input
                  type="text"
                  value={focusArea}
                  onChange={(e) => setFocusArea(e.target.value)}
                  placeholder={isOr ? 'ଯଥା: ସୂତ୍ର ଓ ସଂଜ୍ଞା' : 'e.g., Formulas & key laws'}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Optional Paste Text Area */}
          <div className="lg:col-span-7 flex flex-col">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isOr
                ? 'କିମ୍ବା ଅଧ୍ୟୟନ ପାଠ୍ୟ / ନୋଟ୍ସ ପେଷ୍ଟ୍ କରନ୍ତୁ'
                : 'Or Paste Chapter / Document Text Directly'}
            </label>
            <textarea
              rows={6}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={
                isOr
                  ? 'ଏଠାରେ ଅଧ୍ୟାୟର ପାଠ୍ୟ ପେଷ୍ଟ୍ କରନ୍ତୁ କିମ୍ବା ବାମ ପଟେ PDF ଅପଲୋଡ୍ କରନ୍ତୁ...'
                  : 'Paste chapter text here, or upload a PDF document on the left...'
              }
              className="flex-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 leading-relaxed"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading || (!fileData && !rawText.trim())}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-6 py-3.5 text-base font-bold hover:bg-emerald-900 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer min-h-[52px]"
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>{isOr ? 'PDF ବିଶ୍ଳେଷଣ କରି ନୋଟ୍ସ ପ୍ରସ୍ତୁତ ହେଉଛି...' : 'Extracting content & generating study notes...'}</span>
              </>
            ) : (
              <>
                <BookMarked className="w-5 h-5" />
                <span>{isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ ଅଧ୍ୟୟନ ନୋଟ୍ସ ତିଆରି କରନ୍ତୁ' : 'Generate Structured Study Notes'}</span>
              </>
            )}
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900 flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* Generated Structured Study Notes (Print-Ready A4 Sheet) */}
      {result && (
        <article className="print-paper-sheet rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-8">
          {/* Header & Export Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b-2 border-slate-900 pb-5">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                {result.subject} · {result.estimatedReadTime}
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-950">{result.title}</h2>
            </div>

            <div className="no-print print:hidden flex flex-wrap items-center gap-2 shrink-0">
              <ReadAloudButton text={result.spokenSummary} lang={lang} />
              <button
                type="button"
                onClick={handleDownloadNotes}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[44px]"
              >
                <Download className="w-4 h-4" />
                <span>{isOr ? 'ଡାଉନଲୋଡ୍ (.md)' : 'Download (.md)'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 text-white px-3.5 py-2.5 text-sm font-semibold hover:bg-slate-800 cursor-pointer min-h-[44px]"
              >
                <Printer className="w-4 h-4" />
                <span>{isOr ? 'ପ୍ରିଣ୍ଟ / PDF' : 'Print / Save PDF'}</span>
              </button>
            </div>
          </div>

          {/* 1. Executive Summary */}
          <section className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-1.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-900">
              {isOr ? 'ଅଧ୍ୟାୟର ମୁଖ୍ୟ ସାରାଂଶ (Executive Summary)' : 'Executive Summary'}
            </h3>
            <p className="text-base text-slate-900 leading-relaxed">{result.executiveSummary}</p>
          </section>

          {/* 2. Key Definitions */}
          {result.keyDefinitions.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-lg font-bold text-slate-950 border-b border-slate-200 pb-2">
                {isOr ? 'ମୁଖ୍ୟ ସଂଜ୍ଞା ଓ ଶବ୍ଦକୋଷ (Key Definitions)' : 'Key Definitions & Glossary'}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {result.keyDefinitions.map((def, idx) => (
                  <div
                    key={idx}
                    className="print-avoid-break rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5"
                  >
                    <p className="text-base font-bold text-emerald-900">{def.term}</p>
                    <p className="text-sm text-slate-800 leading-relaxed">{def.definition}</p>
                    {def.example && (
                      <p className="text-xs text-slate-600 pt-1">
                        <strong className="text-slate-800">
                          {isOr ? 'ଉଦାହରଣ: ' : 'Example: '}
                        </strong>
                        {def.example}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 3. Structured Study Points by Section */}
          {result.structuredSections.length > 0 && (
            <section className="space-y-4">
              <h3 className="text-lg font-bold text-slate-950 border-b border-slate-200 pb-2">
                {isOr ? 'ବିଷୟଭିତ୍ତିକ ଅଧ୍ୟୟନ ପଏଣ୍ଟ (Structured Study Points)' : 'Structured Study Notes'}
              </h3>
              <div className="space-y-4">
                {result.structuredSections.map((sec, idx) => (
                  <div
                    key={idx}
                    className="print-avoid-break rounded-xl border border-slate-200 bg-white p-5 space-y-3"
                  >
                    <div className="space-y-1">
                      <h4 className="text-base font-bold text-slate-950">
                        <span className="font-mono-tabular text-emerald-800 mr-2">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        {sec.heading}
                      </h4>
                      <p className="text-sm font-semibold text-emerald-900">{sec.keyTakeaway}</p>
                    </div>
                    <ul className="space-y-1.5 text-sm text-slate-800 list-disc pl-5 leading-relaxed">
                      {sec.bulletPoints.map((pt, pIdx) => (
                        <li key={pIdx}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 4. Important Formulas / Laws / Quick Facts */}
          {result.importantFormulasOrFacts.length > 0 && (
            <section className="print-avoid-break rounded-xl border border-amber-200 bg-amber-50/70 p-5 space-y-2.5">
              <h3 className="text-base font-bold text-amber-950">
                {isOr ? 'ଗୁରୁତ୍ୱପୂର୍ଣ୍ଣ ସୂତ୍ର, ନିୟମ ଓ ତଥ୍ୟ' : 'Important Formulas, Laws & Key Facts'}
              </h3>
              <ul className="space-y-1.5 text-sm font-medium text-amber-950 list-disc pl-5">
                {result.importantFormulasOrFacts.map((fact, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {fact}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* 5. Self-Check Revision Questions */}
          {result.revisionQuestions.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-lg font-bold text-slate-950 border-b border-slate-200 pb-2">
                {isOr ? 'ଅଭ୍ୟାସ ଓ ପୁନରାବୃତ୍ତି ପ୍ରଶ୍ନୋତ୍ତର' : 'Self-Check Revision Questions'}
              </h3>
              <div className="space-y-2.5">
                {result.revisionQuestions.map((item, idx) => {
                  const isOpen = Boolean(openQuestionIdx[idx]);
                  return (
                    <div
                      key={idx}
                      className="print-avoid-break rounded-xl border border-slate-200 bg-white overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setOpenQuestionIdx((prev) => ({ ...prev, [idx]: !prev[idx] }))
                        }
                        className="w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer"
                      >
                        <span className="text-sm font-bold text-slate-950">
                          <span className="font-mono-tabular text-emerald-800 mr-2">Q{idx + 1}.</span>
                          {item.question}
                        </span>
                        <span className="no-print print:hidden text-slate-500 shrink-0">
                          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </span>
                      </button>
                      <div
                        className={`${
                          isOpen ? 'block' : 'hidden print:block'
                        } px-4 pb-4 pt-1 border-t border-slate-100 text-sm text-slate-700 leading-relaxed bg-slate-50/50`}
                      >
                        <strong className="text-emerald-900">
                          {isOr ? 'ଉତ୍ତର: ' : 'Answer: '}
                        </strong>
                        {item.answer}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </article>
      )}
    </div>
  );
}
