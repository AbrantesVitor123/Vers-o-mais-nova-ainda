// App.tsx
import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { GoogleGenerativeAI } from "@google/genai";
import {
  Users,
  Target,
  GitMerge,
  FileCheck2,
  TrendingUp,
  ShieldAlert,
  Gauge,
  LucideProps,
} from 'lucide-react';

import MainSidebar from './components/MainSidebar';
import Questionnaire from './components/Questionnaire';
import Sidebar from './components/Sidebar';
import WelcomeScreen from './components/WelcomeScreen';
import Report from './components/Report';
import SavedReports from './components/SavedReports';
import QuestionnaireControls from './components/QuestionnaireControls';
import ConsultantArea from './components/ConsultantArea';

import { ALL_QUESTIONS, APP_TOPICS } from './constants/questions';
import type {
  AnswersState, Answer, Question, Topic, Diagnosis, ReportData,
  Folder, TopicCompliance, SubtopicCompliance, AnswerValue,
  QuestionnaireViewMode, QuestionType, AiCheckResult, View, FilterStatus
} from './types';

const STORAGE_KEY = 'ifrs-diagnoses-storage-v5';

export const isAnswerProvided = (answer: Answer | undefined): boolean => !!answer?.confirmed;

export const formatAnswerForPrompt = (value: AnswerValue, type: QuestionType): string => {
  if (value === null) return "Não aplicável.";
  if (value === undefined) return "Não respondido.";
  switch (type) {
    case 'boolean':
      return value ? "Verdadeiro" : "Falso";
    case 'multiple_choice':
      return Array.isArray(value) ? value.join(', ') : String(value);
    default:
      return String(value);
  }
};

const performAiCheck = async (question: Question, answer: Answer): Promise<AiCheckResult | null> => {
  try {
    const apiKey = (import.meta as any).env?.VITE_GEMINI_API_KEY || '';
    if (!apiKey) {
      console.warn('VITE_GEMINI_API_KEY is not set. AI Check will be skipped.');
      return null;
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

    const promptText = `As an IFRS compliance expert, analyze if the following answer and evidence sufficiently address the question.
- Question: "${question.text}"
- Answer: "${formatAnswerForPrompt(answer.value, question.type)}"
- Evidence: "${answer.evidence}"
Evaluate the answer. Status can be 'sufficient', 'insufficient', or 'partial'. Provide the evaluation in JSON format.`;

    const result = await model.generateContent({
        contents: [{ role: "user", parts: [{ text: promptText }] }],
        generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
        }
    });
    
    const raw = result.response.text();
    if (!raw) return null;

    return JSON.parse(raw) as AiCheckResult;
  } catch (error) {
    console.error(`AI Check failed for question ${question.id}:`, error);
    return null;
  }
};

const analyzeReportViaApi = async (file: File, prompt: string) => {
    const form = new FormData();
    form.append('file', file);
    form.append('prompt', prompt);
  
    const r = await fetch('/api/analyze', { method: 'POST', body: form });
    const json = await r.json().catch(() => ({}));
  
    if (!r.ok || json.error) {
      throw new Error(json.error || `Analysis failed (HTTP ${r.status})`);
    }
  
    const text = json?.data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') ?? '';
    if (!text) throw new Error('Empty response from model.');
    return JSON.parse(text);
  };
  
  const buildReportPrompt = () => {
    const questionsForPrompt = ALL_QUESTIONS.map(({ id, text, type, options }) => ({ id, text, type, options: options || [] }));
    return `You are an AI assistant specializing in corporate sustainability reports (IFRS S1/S2). Your task is to analyze the provided document and answer a series of compliance questions.
  
  Instructions:
  - Respond in valid JSON format. Do not include introductory text or markdown.
  - For each question, find the most relevant information in the document.
  - If you cannot find an answer, omit the question from the final JSON response.
  - For 'boolean' type questions, the 'value' must be a string "true" or "false".
  - For 'single_choice' questions, the 'value' must be one of the provided options.
  - For 'multiple_choice' questions, the 'value' must be a comma-separated string of the selected options.
  - For 'text' or 'text_block' questions, provide a concise but complete answer based on the document as the 'value'.
  - The 'evidence' field must contain a direct quote from the document that supports the answer.
  
  Here are the questions:
  ${JSON.stringify(questionsForPrompt)}`;
  };
  

const App: React.FC = () => {
    const [diagnoses, setDiagnoses] = useState<Diagnosis[]>([]);
    const [folders, setFolders] = useState<Folder[]>([]);
    const [activeDiagnosisId, setActiveDiagnosisId] = useState<string | null>(null);
    const [view, setView] = useState<View>('saved_reports');
    const [isSending, setIsSending] = useState<boolean>(false);
    const [isAnalyzingReport, setIsAnalyzingReport] = useState<boolean>(false);
    const [filterStatus, setFilterStatus] = useState<FilterStatus>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [activeReportTab, setActiveReportTab] = useState<'overview' | 'summary'>('overview');
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  
    const resetFilters = useCallback(() => {
      setFilterStatus('all');
      setSearchQuery('');
    }, []);
  
    useEffect(() => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const { diagnoses, folders } = JSON.parse(saved);
          setDiagnoses(diagnoses || []);
          setFolders(folders || []);
        }
      } catch (e) {
        console.error("Failed to load data from storage", e);
      }
    }, []);
  
    useEffect(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ diagnoses, folders }));
      } catch (e) {
        console.error("Failed to save data to storage", e);
      }
    }, [diagnoses, folders]);
  
    const activeDiagnosis = useMemo(
      () => diagnoses.find(d => d.id === activeDiagnosisId) || null,
      [diagnoses, activeDiagnosisId]
    );
  
    const handleNewDiagnosis = () => {
      setActiveDiagnosisId(null);
      setView('diagnosis');
      resetFilters();
    };
  
    const handleStart = (companyName: string) => {
      const newDiagnosis: Diagnosis = {
        id: new Date().toISOString(),
        companyName,
        answers: {},
        currentTopicName: APP_TOPICS[0].name,
        reportData: null,
        validatedReportData: null,
        viewMode: 'questionnaire',
        questionnaireViewMode: 'detailed',
        lastUpdated: new Date().toISOString(),
        folderId: null,
      };
      setDiagnoses(prev => [...prev, newDiagnosis]);
      setActiveDiagnosisId(newDiagnosis.id);
      setView('diagnosis');
    };
  
    const handleStartFromReport = async (companyName: string, file: File) => {
      setIsAnalyzingReport(true);
      try {
        const parsedResult = await analyzeReportViaApi(file, buildReportPrompt());
        const generatedAnswers: { questionId: string; value: string; evidence: string }[] = parsedResult?.answers ?? [];
  
        const newAnswers: AnswersState = {};
        generatedAnswers.forEach(gen => {
          const question = ALL_QUESTIONS.find(q => q.id === gen.questionId);
          if (!question) return;
  
          let parsedValue: AnswerValue = null;
          const valueStr = (gen.value ?? '').trim();
  
          if (valueStr) {
            switch (question.type) {
              case 'boolean': parsedValue = valueStr.toLowerCase() === 'true'; break;
              case 'multiple_choice': parsedValue = valueStr.split(',').map(s => s.trim()).filter(Boolean); break;
              default: parsedValue = valueStr; break;
            }
          }
  
          if (parsedValue !== null) {
            newAnswers[question.id] = { value: parsedValue, evidence: gen.evidence, confirmed: true };
          }
        });
  
        const newDiagnosis: Diagnosis = {
          id: new Date().toISOString(),
          companyName,
          answers: newAnswers,
          currentTopicName: APP_TOPICS[0].name,
          reportData: null,
          validatedReportData: null,
          viewMode: 'questionnaire',
          questionnaireViewMode: 'summary',
          lastUpdated: new Date().toISOString(),
          folderId: null,
        };
  
        setDiagnoses(prev => [...prev, newDiagnosis]);
        setActiveDiagnosisId(newDiagnosis.id);
        setView('diagnosis');
      } catch (error) {
        console.error("Error analyzing report:", error);
        alert(`Error analyzing report: ${error instanceof Error ? error.message : "Unknown error"}`);
      } finally {
        setIsAnalyzingReport(false);
      }
    };
  
    const updateActiveDiagnosis = (update: Partial<Diagnosis> | ((d: Diagnosis) => Diagnosis)) => {
      setDiagnoses(prev => prev.map(d => 
        d.id === activeDiagnosisId
          ? { ...(typeof update === 'function' ? update(d) : { ...d, ...update }), lastUpdated: new Date().toISOString() }
          : d
      ));
    };
  
    const handleAnswer = useCallback((questionId: string, answer: Answer) => {
      updateActiveDiagnosis(d => ({ ...d, answers: { ...d.answers, [questionId]: answer } }));
    }, [activeDiagnosisId]);
  
    const generateReportData = (answers: AnswersState, companyName: string, isConsultantReport: boolean): ReportData => {
        let totalPossibleScore = 0, achievedScore = 0, s1PossibleScore = 0, s1AchievedScore = 0, s2PossibleScore = 0, s2AchievedScore = 0;
        const topicScores: { [key: string]: { achieved: number; possible: number; subtopics: { [key: string]: { achieved: number; possible: number } } } } = {};
        APP_TOPICS.forEach(t => { topicScores[t.name] = { achieved: 0, possible: 0, subtopics: {} }; });
        const deficiencies: Question[] = [];
    
        ALL_QUESTIONS.forEach(q => {
            const weight = 1;
            const answer = answers[q.id];
            if (!topicScores[q.topic].subtopics[q.subtopic]) {
                topicScores[q.topic].subtopics[q.subtopic] = { achieved: 0, possible: 0 };
            }
            totalPossibleScore += weight;
            topicScores[q.topic].possible += weight;
            topicScores[q.topic].subtopics[q.subtopic].possible += weight;
            const isS1 = q.reference.includes('IFRS S1');
            const isS2 = q.reference.includes('IFRS S2');
            if (isS1) s1PossibleScore += weight;
            if (isS2) s2PossibleScore += weight;
            let questionScore = 0;
            if (isAnswerProvided(answer) && answer?.aiCheck) {
                switch (answer.aiCheck.status) {
                    case 'sufficient': questionScore = 1.0; break;
                    case 'partial': questionScore = 0.5; break;
                    default: questionScore = 0; break;
                }
            }
            const questionAchievedScore = questionScore * weight;
            achievedScore += questionAchievedScore;
            topicScores[q.topic].achieved += questionAchievedScore;
            topicScores[q.topic].subtopics[q.subtopic].achieved += questionAchievedScore;
            if (isS1) s1AchievedScore += questionAchievedScore;
            if (isS2) s2AchievedScore += questionAchievedScore;
            if (questionScore < 1) deficiencies.push(q);
        });
    
        const weightedCompliance = totalPossibleScore > 0 ? (achievedScore / totalPossibleScore) * 100 : 100;
        const s1Compliance = s1PossibleScore > 0 ? (s1AchievedScore / s1PossibleScore) * 100 : 100;
        const s2Compliance = s2PossibleScore > 0 ? (s2AchievedScore / s2PossibleScore) * 100 : 100;
        const topicCompliance: TopicCompliance[] = APP_TOPICS.map(t => {
            const topicData = topicScores[t.name];
            const subtopicsCompliance: SubtopicCompliance[] = Object.entries(topicData.subtopics)
                .map(([subtopicName, subtopicData]) => ({ name: subtopicName, compliance: subtopicData.possible > 0 ? (subtopicData.achieved / subtopicData.possible) * 100 : 100 }))
                .sort((a, b) => a.compliance - b.compliance);
            return { topic: t.name, compliance: topicData.possible > 0 ? (topicData.achieved / topicData.possible) * 100 : 100, subtopics: subtopicsCompliance };
        });
    
        return {
            allQuestions: ALL_QUESTIONS,
            deficiencies,
            allAnswers: answers,
            companyName,
            answeredQuestions: ALL_QUESTIONS.filter(q => isAnswerProvided(answers[q.id])).length,
            totalQuestions: ALL_QUESTIONS.length,
            generatedAt: new Date().toISOString(),
            weightedCompliance,
            s1Compliance,
            s2Compliance,
            topicCompliance,
            isConsultantReport,
        };
    };
    
    const handleSendReport = async () => {
        if (!activeDiagnosis) return;
        setIsSending(true);
    
        const currentAnswers = { ...activeDiagnosis.answers };
        const questionsToVerify = ALL_QUESTIONS.filter(q => isAnswerProvided(currentAnswers[q.id]) && !currentAnswers[q.id]?.aiCheck);
    
        for (const question of questionsToVerify) {
            const answer = currentAnswers[question.id];
            if(answer) {
                const aiCheckResult = await performAiCheck(question, answer);
                if (aiCheckResult) currentAnswers[question.id] = { ...answer, aiCheck: aiCheckResult };
            }
            await new Promise(resolve => setTimeout(resolve, 200));
        }
    
        const reportData = generateReportData(currentAnswers, activeDiagnosis.companyName, false);
        updateActiveDiagnosis({ answers: currentAnswers, reportData, viewMode: 'report' });
        setActiveReportTab('overview');
        setIsSending(false);
    };

    const handleGenerateValidatedReport = async (diagnosisId: string) => {
        setIsAnalyzingReport(true);
        try {
            const diagnosis = diagnoses.find(d => d.id === diagnosisId);
            if (!diagnosis) return;
    
            const currentAnswers = { ...diagnosis.answers };
            const questionsToVerify = ALL_QUESTIONS.filter(q => isAnswerProvided(currentAnswers[q.id]) && !currentAnswers[q.id]?.aiCheck);
    
            for (const question of questionsToVerify) {
                const answer = currentAnswers[question.id];
                if(answer) {
                    const aiCheckResult = await performAiCheck(question, answer);
                    if (aiCheckResult) currentAnswers[question.id] = { ...answer, aiCheck: aiCheckResult };
                }
                await new Promise(resolve => setTimeout(resolve, 200));
            }
    
            const validatedReport = generateReportData(currentAnswers, diagnosis.companyName, true);
            setDiagnoses(prev => prev.map(d =>
                d.id === diagnosisId
                  ? { ...d, answers: currentAnswers, validatedReportData: validatedReport, lastUpdated: new Date().toISOString() }
                  : d
              ));
        } finally {
            setIsAnalyzingReport(false);
        }
    };

    const filteredAndSearchedQuestions = useMemo(() => {
        if (!activeDiagnosis) return [];
        const query = searchQuery.toLowerCase().trim();
        return ALL_QUESTIONS
            .filter(q => {
                if (filterStatus === 'answered') return isAnswerProvided(activeDiagnosis.answers[q.id]);
                if (filterStatus === 'unanswered') return !isAnswerProvided(activeDiagnosis.answers[q.id]);
                return true;
            })
            .filter(q => !query || q.text.toLowerCase().includes(query) || q.subtopic.toLowerCase().includes(query) || q.topic.toLowerCase().includes(query) || q.reference.toLowerCase().includes(query));
    }, [activeDiagnosis, filterStatus, searchQuery]);

    const renderDiagnosisView = () => {
        if (!activeDiagnosis) {
            return <WelcomeScreen onStart={handleStart} onStartFromReport={handleStartFromReport} isAnalyzing={isAnalyzingReport} />;
        }
        if (activeDiagnosis.viewMode === 'report' && activeDiagnosis.reportData) {
            return <Report reportData={activeDiagnosis.reportData} topics={APP_TOPICS} onBackToList={() => setView('saved_reports')} onReturnToEdit={() => updateActiveDiagnosis({ viewMode: 'questionnaire' })} activeTab={activeReportTab} onTabChange={setActiveReportTab} />;
        }

        const isSearching = searchQuery.trim().length > 0;
        const progress = { answered: ALL_QUESTIONS.filter(q => isAnswerProvided(activeDiagnosis.answers[q.id])).length, total: ALL_QUESTIONS.length };
        const currentTopic = APP_TOPICS.find(t => t.name === activeDiagnosis.currentTopicName) || APP_TOPICS[0];
        const questionsForDetailedView = isSearching ? filteredAndSearchedQuestions : filteredAndSearchedQuestions.filter(q => q.topic === currentTopic.name);

        return (
            <div className="h-full flex flex-col">
                <div className="flex-shrink-0 text-2xl font-bold text-slate-800 pb-4 border-b border-slate-200">
                    Diagnóstico IFRS <span className="font-light text-slate-500">| {activeDiagnosis.companyName}</span>
                </div>
                <div className="flex-shrink-0 mt-6">
                    <QuestionnaireControls filterStatus={filterStatus} onFilterChange={setFilterStatus} searchQuery={searchQuery} onSearchChange={setSearchQuery} resultsCount={ALL_QUESTIONS.length} questionnaireViewMode={activeDiagnosis.questionnaireViewMode} onQuestionnaireViewModeChange={(mode) => updateActiveDiagnosis({ questionnaireViewMode: mode })} />
                </div>
                <div className="flex gap-8 flex-1 overflow-hidden mt-6">
                    <aside className={`flex-shrink-0 h-full transition-all duration-300 ease-in-out ${isSidebarCollapsed ? 'w-20' : 'w-80'}`}>
                        <Sidebar topics={APP_TOPICS} currentTopicName={isSearching ? '' : activeDiagnosis.currentTopicName} onSelectTopic={(topic) => updateActiveDiagnosis({ currentTopicName: topic })} progress={progress} onSendReport={handleSendReport} isSending={isSending} isCollapsed={isSidebarCollapsed} onToggleCollapse={() => setIsSidebarCollapsed(p => !p)} />
                    </aside>
                    <main className="flex-1 h-full overflow-y-auto pr-2">
                        <Questionnaire topic={currentTopic} questionsForTopic={questionsForDetailedView} answers={activeDiagnosis.answers} onAnswer={handleAnswer} questionnaireViewMode={activeDiagnosis.questionnaireViewMode} allQuestions={filteredAndSearchedQuestions} allTopics={APP_TOPICS} isSearching={isSearching} />
                    </main>
                </div>
            </div>
        );
    };

    return (
        <div className="h-screen max-h-screen flex bg-slate-50 text-slate-800">
            <MainSidebar currentView={view} onSetView={setView} onNewDiagnosis={handleNewDiagnosis} />
            <div className="flex-1 flex flex-col overflow-hidden">
                <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
                    {view === 'saved_reports' && <SavedReports diagnoses={diagnoses} folders={folders} onLoad={(id) => { setActiveDiagnosisId(id); setView('diagnosis'); }} onDelete={(id) => setDiagnoses(d => d.filter(diag => diag.id !== id))} onNew={handleNewDiagnosis} onCreateFolder={(name) => setFolders(f => [...f, { id: new Date().toISOString(), name }])} onDeleteFolder={(id) => setFolders(f => f.filter(folder => folder.id !== id))} onMoveToFolder={(diagId, folderId) => setDiagnoses(diags => diags.map(d => d.id === diagId ? { ...d, folderId } : d))} />}
                    {view === 'diagnosis' && renderDiagnosisView()}
                    {view === 'consultant_area' && <ConsultantArea diagnoses={diagnoses} onUpdateAnswerValidation={(diagId, qId, status, comment) => setDiagnoses(diags => diags.map(d => d.id === diagId ? { ...d, answers: { ...d.answers, [qId]: { ...d.answers[qId], validationStatus: status, consultantComment: comment } } } : d))} onAnswerUpdate={(diagId, qId, newAnswer) => setDiagnoses(diags => diags.map(d => d.id === diagId ? { ...d, answers: { ...d.answers, [qId]: newAnswer } } : d))} onGenerateValidatedReport={handleGenerateValidatedReport} isGeneratingReport={isAnalyzingReport} />}
                </main>
            </div>
        </div>
    );
};

export default App;