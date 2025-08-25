// components/Questionnaire.tsx
import React, { useState, useEffect, useMemo } from 'react';
import { GoogleGenerativeAI } from "@google/genai";
import type { Question, Answer, AnswersState, Attachment, AnswerValue, QuestionType, Topic, AiCheckResult } from '../types';
import { formatAnswerForPrompt } from '../App';
import { Sparkles, Loader2 } from 'lucide-react';
import AiCheckDisplay from './AiCheckDisplay';

const isAnswerValueProvided = (val: AnswerValue): boolean => {
    if (val === null || val === undefined) return false;
    if (typeof val === 'string') return val.trim() !== '';
    if (Array.isArray(val)) return val.length > 0;
    return typeof val === 'boolean';
};

const BooleanInput: React.FC<{ value: boolean | null, onChange: (value: boolean) => void }> = ({ value, onChange }) => ( <div className="flex space-x-2"> <button type="button" onClick={() => onChange(true)} className={`px-4 py-2 rounded-lg font-semibold transition-all duration-200 flex items-center justify-center gap-2 border-2 ${ value === true ? 'bg-teal-600 text-white border-teal-600 shadow-sm' : 'bg-white text-slate-700 border-slate-300 hover:border-teal-500 hover:text-teal-600' }`} > <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg> Verdadeiro </button> <button type="button" onClick={() => onChange(false)} className={`px-4 py-2 rounded-lg font-semibold transition-all duration-200 flex items-center justify-center gap-2 border-2 ${ value === false ? 'bg-red-600 text-white border-red-600 shadow-sm' : 'bg-white text-slate-700 border-slate-300 hover:border-red-500 hover:text-red-600' }`} > <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg> Falso </button> </div> );
const TextInput: React.FC<{ value: string, onChange: (value: string) => void }> = ({ value, onChange }) => ( <input type="text" value={value} onChange={(e) => onChange(e.target.value)} className="w-full p-3 border rounded-lg bg-white text-slate-800 focus:ring-2 transition border-slate-300 focus:ring-teal-500 focus:border-teal-500" placeholder="Digite sua resposta" /> );
const TextBlockInput: React.FC<{ value: string, onChange: (value: string) => void }> = ({ value, onChange }) => ( <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={4} className="w-full p-3 border rounded-lg bg-white text-slate-800 focus:ring-2 transition border-slate-300 focus:ring-teal-500 focus:border-teal-500" placeholder="Digite sua resposta detalhada" /> );
const SingleChoiceInput: React.FC<{ value: string | null, onChange: (value: string) => void, options: string[] }> = ({ value, onChange, options }) => ( <div className="space-y-2"> {options.map(option => ( <label key={option} className="flex items-center p-3 border rounded-lg cursor-pointer transition-all hover:border-teal-500 has-[:checked]:bg-teal-50 has-[:checked]:border-teal-500"> <input type="radio" name={option} value={option} checked={value === option} onChange={(e) => onChange(e.target.value)} className="h-4 w-4 text-teal-600 border-slate-400 focus:ring-teal-500" /> <span className="ml-3 text-slate-800 font-medium">{option}</span> </label> ))} </div> );
const MultipleChoiceInput: React.FC<{ value: string[], onChange: (value: string[]) => void, options: string[] }> = ({ value, onChange, options }) => { const handleChange = (option: string, checked: boolean) => { onChange(checked ? [...value, option] : value.filter(v => v !== option)); }; return ( <div className="space-y-2"> {options.map(option => ( <label key={option} className="flex items-center p-3 border rounded-lg cursor-pointer transition-all hover:border-teal-500 has-[:checked]:bg-teal-50 has-[:checked]:border-teal-500"> <input type="checkbox" value={option} checked={value.includes(option)} onChange={(e) => handleChange(option, e.target.checked)} className="h-4 w-4 text-teal-600 border-slate-400 rounded focus:ring-teal-500" /> <span className="ml-3 text-slate-800 font-medium">{option}</span> </label> ))} </div> ); };
export const QuestionInput: React.FC<{ question: Question, value: AnswerValue, onChange: (value: AnswerValue) => void }> = ({ question, value, onChange }) => {
    switch (question.type) {
        case 'boolean': return <BooleanInput value={value as boolean | null} onChange={onChange} />;
        case 'text': return <TextInput value={value as string || ''} onChange={onChange} />;
        case 'text_block': return <TextBlockInput value={value as string || ''} onChange={onChange} />;
        case 'single_choice': return <SingleChoiceInput value={value as string | null} onChange={onChange} options={question.options!} />;
        case 'multiple_choice': return <MultipleChoiceInput value={Array.isArray(value) ? value : []} onChange={onChange} options={question.options!} />;
        default: return <p>Unsupported question type.</p>;
    }
};
export const EvidenceBlock: React.FC<{ evidence: string; attachment?: Attachment; prompt: string; onEvidenceChange: (value: string) => void; onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void; onRemoveAttachment: () => void; }> = ({ evidence, attachment, prompt, onEvidenceChange, onFileChange, onRemoveAttachment }) => ( <div className="mt-6 pt-6 border-t border-slate-200"> <h4 className="text-sm font-bold text-slate-600 mb-3">Evidência e Justificativa</h4> <div className="space-y-4"> <textarea value={evidence} onChange={(e) => onEvidenceChange(e.target.value)} placeholder={prompt} rows={4} className="w-full p-3 pr-4 border rounded-lg bg-slate-50 text-slate-800 focus:ring-2 transition border-slate-300 focus:ring-teal-500 focus:border-teal-500 focus:bg-white" /> <div> {attachment ? ( <div className="flex items-center justify-between p-3 bg-slate-100 border border-slate-200 rounded-lg"> <div className="flex items-center gap-2 overflow-hidden"> <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-slate-500 flex-shrink-0"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/></svg> <span className="text-sm font-medium text-slate-800 truncate" title={attachment.name}>{attachment.name}</span> </div> <button onClick={onRemoveAttachment} className="p-1.5 text-slate-500 hover:bg-red-100 hover:text-red-600 rounded-full transition-colors flex-shrink-0" aria-label="Remover anexo"> <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg> </button> </div> ) : ( <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-sm text-slate-700 bg-white border-2 border-slate-300 hover:border-teal-500 hover:text-teal-600 transition-colors shadow-sm"> <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.59a2 2 0 0 1-2.83-2.83l.79-.79"/></svg> Anexar Evidência <input type="file" className="hidden" onChange={onFileChange} accept=".pdf,.jpg,.jpeg,.png,.txt,.doc,.docx" /> </label> )} <p className="text-xs text-slate-500 mt-2">Max size: 2MB.</p> </div> </div> </div> );

const EditQuestionModal: React.FC<{ isOpen: boolean; onClose: () => void; question: Question; initialAnswer: Answer; onAnswer: (questionId: string, answer: Answer) => void; }> = ({ isOpen, onClose, question, initialAnswer, onAnswer }) => {
    const [currentAnswer, setCurrentAnswer] = useState(initialAnswer);
    const [isAiChecking, setIsAiChecking] = useState(false);

    useEffect(() => {
        if (isOpen) setCurrentAnswer(initialAnswer);
    }, [isOpen, initialAnswer]);

    if (!isOpen) return null;

    const handleAiCheck = async () => {
        setIsAiChecking(true);
        try {
            const apiKey = (import.meta as any).env?.VITE_GEMINI_API_KEY || '';
            if (!apiKey) throw new Error("API Key not found");
            
            const genAI = new GoogleGenerativeAI(apiKey);
            const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

            const promptText = `As an IFRS compliance expert, analyze if the following answer and evidence sufficiently address the question.
- Question: "${question.text}"
- Answer: "${formatAnswerForPrompt(currentAnswer.value, question.type)}"
- Evidence: "${currentAnswer.evidence}"
Evaluate the answer. Status can be 'sufficient', 'insufficient', or 'partial'. Provide the evaluation in JSON format.`;

            const result = await model.generateContent({
                contents: [{ role: "user", parts: [{ text: promptText }] }],
                generationConfig: {
                    responseMimeType: 'application/json',
                    temperature: 0.1,
                }
            });
            
            const raw = result.response.text();
            setCurrentAnswer(prev => ({ ...prev, aiCheck: JSON.parse(raw) as AiCheckResult }));
        } catch (error) {
            console.error("AI Check failed:", error);
            alert("An error occurred during AI Check.");
        } finally {
            setIsAiChecking(false);
        }
    };
    
    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || file.size > 2 * 1024 * 1024) {
            alert("Arquivo inválido ou muito grande (máx 2MB).");
            return;
        }
        const reader = new FileReader();
        reader.onload = (event) => setCurrentAnswer(prev => ({...prev, attachment: { name: file.name, type: file.type, content: event.target?.result as string }}));
        reader.readAsDataURL(file);
    };

    const handleSave = () => {
        onAnswer(question.id, { ...currentAnswer, confirmed: true });
        onClose();
    };

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
                <header className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-200">
                    <h2 className="text-lg font-bold text-slate-800">Editar Resposta ({question.id})</h2>
                    <button onClick={onClose} className="p-2 text-slate-500 hover:bg-slate-100 rounded-full"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
                </header>
                <main className="p-5 sm:p-6 overflow-y-auto space-y-6">
                    <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                        <p className="text-base font-semibold text-slate-900">{question.text}</p>
                        <p className="mt-2 text-xs font-mono text-slate-600 bg-slate-200 inline-block px-2 py-0.5 rounded">{question.reference}</p>
                    </div>
                    <QuestionInput question={question} value={currentAnswer.value} onChange={(value) => setCurrentAnswer(p => ({...p, value}))} />
                    <EvidenceBlock evidence={currentAnswer.evidence} attachment={currentAnswer.attachment} prompt={question.evidence_prompt} onEvidenceChange={(evidence) => setCurrentAnswer(p => ({...p, evidence}))} onFileChange={handleFileChange} onRemoveAttachment={() => setCurrentAnswer(p => ({...p, attachment: undefined}))} />
                    <AiCheckDisplay aiCheck={currentAnswer.aiCheck} />
                </main>
                <footer className="flex-shrink-0 flex justify-end items-center gap-3 p-4 bg-slate-50 border-t border-slate-200">
                    <button onClick={onClose} className="px-4 py-2 rounded-lg font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 shadow-sm">Cancelar</button>
                    <button onClick={handleAiCheck} disabled={isAiChecking || !isAnswerValueProvided(currentAnswer.value)} className="px-4 py-2 rounded-lg font-semibold text-teal-700 bg-teal-100 border border-teal-200 hover:bg-teal-200/60 transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
                        {isAiChecking ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                        Verificar com IA
                    </button>
                    <button onClick={handleSave} className="px-4 py-2 rounded-lg font-semibold text-white bg-teal-600 hover:bg-teal-700 transition-colors shadow-sm">Salvar Alterações</button>
                </footer>
            </div>
        </div>
    );
};

const SummaryView: React.FC<{ allQuestions: Question[]; allTopics: Topic[]; answers: AnswersState; onAnswer: (questionId: string, answer: Answer) => void; }> = ({ allQuestions, allTopics, answers, onAnswer }) => {
    const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
    const editingAnswer = editingQuestion ? (answers[editingQuestion.id] ?? { value: null, evidence: '' }) : undefined;
    const getSummaryAnswerText = (q: Question, a: Answer | undefined) => {
        if (!a?.confirmed) return <span className="text-slate-500 italic">Pendente</span>;
        if (a.value === null) return <span className="font-semibold text-slate-600">N/A</span>;
        if (q.type === 'boolean') return a.value ? <span className="font-semibold text-teal-700">Verdadeiro</span> : <span className="font-semibold text-red-700">Falso</span>;
        if (q.type === 'multiple_choice' && Array.isArray(a.value)) return <span className="text-slate-800">{a.value.length} sel.</span>;
        return <span className="font-semibold text-slate-700">Preenchido</span>;
    };
    return (
        <div className="bg-white rounded-xl shadow-lg p-0 sm:p-2 mt-2 border border-slate-200">
            <div className="overflow-x-auto">
                <table className="min-w-full border-collapse">
                    <thead className="bg-slate-50">
                        <tr>
                            <th className="p-4 text-left text-sm font-semibold text-slate-600">Cód.</th>
                            <th className="p-4 text-left text-sm font-semibold text-slate-600 w-2/5">Elemento</th>
                            <th className="p-4 text-left text-sm font-semibold text-slate-600">Ref.</th>
                            <th className="p-4 text-left text-sm font-semibold text-slate-600">Resp.</th>
                            <th className="p-4 text-left text-sm font-semibold text-slate-600">Status</th>
                            <th className="p-4 text-left text-sm font-semibold text-slate-600">Ações</th>
                        </tr>
                    </thead>
                    <tbody>
                        {allTopics.map(topic => (
                            <React.Fragment key={topic.name}>
                                <tr className="bg-slate-100 border-t border-b border-slate-200"><td colSpan={6} className="p-3 text-md font-bold text-slate-700">{topic.name}</td></tr>
                                {allQuestions.filter(q => q.topic === topic.name).map(q => {
                                    const answer = answers[q.id];
                                    const answered = answer?.confirmed;
                                    return (
                                        <tr key={q.id} className="border-b border-slate-200 hover:bg-slate-50">
                                            <td className="p-4 text-sm font-medium whitespace-nowrap text-slate-500">{q.id}</td>
                                            <td className="p-4 text-sm text-slate-800">{q.text}</td>
                                            <td className="p-4 text-sm font-mono whitespace-nowrap text-slate-600">{q.reference}</td>
                                            <td className="p-4 text-sm">{getSummaryAnswerText(q, answer)}</td>
                                            <td className="p-4 text-sm whitespace-nowrap">{answered ? <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-teal-100 text-teal-800">Respondida</span> : <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">Pendente</span>}</td>
                                            <td className="p-4 text-sm whitespace-nowrap"><button onClick={() => setEditingQuestion(q)} className="flex items-center gap-1.5 text-sm font-semibold text-teal-600 hover:text-teal-800"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>{answered ? 'Editar' : 'Responder'}</button></td>
                                        </tr>
                                    );
                                })}
                            </React.Fragment>
                        ))}
                    </tbody>
                </table>
            </div>
            {editingQuestion && editingAnswer && <EditQuestionModal isOpen={!!editingQuestion} onClose={() => setEditingQuestion(null)} question={editingQuestion} initialAnswer={editingAnswer} onAnswer={onAnswer} />}
        </div>
    );
};

const QuestionCard: React.FC<{ question: Question; initialAnswer: Answer; onAnswer: (questionId: string, answer: Answer) => void; isSearching: boolean; }> = ({ question, initialAnswer, onAnswer, isSearching }) => {
    const [answer, setAnswer] = useState<Answer>(initialAnswer);
    const [isDirty, setIsDirty] = useState(false);
    const [visibleInfo, setVisibleInfo] = useState(false);
    const [isAiChecking, setIsAiChecking] = useState(false);

    useEffect(() => {
        setAnswer(initialAnswer);
        setIsDirty(false);
    }, [initialAnswer]);

    const updateAnswerState = (updatedFields: Partial<Answer>) => {
        setAnswer(prev => ({ ...prev, ...updatedFields }));
        setIsDirty(true);
    };

    const handleAiCheck = async () => {
        setIsAiChecking(true);
        try {
            const apiKey = (import.meta as any).env?.VITE_GEMINI_API_KEY || '';
            if (!apiKey) throw new Error("API Key not found");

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
            updateAnswerState({ aiCheck: JSON.parse(raw) as AiCheckResult });
        } catch (error) {
            console.error("AI Check failed:", error);
            alert("An error occurred during AI Check.");
        } finally {
            setIsAiChecking(false);
        }
    };
    
    const handleConfirm = () => {
        onAnswer(question.id, { ...answer, confirmed: true });
        setIsDirty(false);
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            if (file.size > 2 * 1024 * 1024) {
                alert("File size exceeds 2MB limit.");
                return;
            }
            const reader = new FileReader();
            reader.onload = (event) => updateAnswerState({ attachment: { name: file.name, type: file.type, content: event.target?.result as string }});
            reader.readAsDataURL(file);
        }
    };

    return (
        <div className="relative bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
            {isSearching && <div className="absolute top-3 left-4 text-xs font-bold text-teal-800 bg-teal-100 px-2.5 py-1 rounded-full border border-teal-200">{question.topic}</div>}
            <h3 className={`text-base font-semibold text-slate-800 leading-relaxed ${isSearching ? 'pt-8 sm:pt-0' : ''}`}>{question.text}</h3>
            <div className="mt-3 flex items-center gap-x-2">
                <p className="text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200">{question.reference}</p>
                {question.reference_text && <button onClick={() => setVisibleInfo(p => !p)} className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg></button>}
            </div>
            {visibleInfo && question.reference_text && <div className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-lg"><div className="text-sm text-slate-700" dangerouslySetInnerHTML={{__html: question.reference_text.replace(/---/g, '<hr class="my-3 border-slate-300" />')}}></div></div>}
            <div className="mt-5"><QuestionInput question={question} value={answer.value} onChange={(value) => updateAnswerState({ value })} /></div>
            <EvidenceBlock evidence={answer.evidence} attachment={answer.attachment} prompt={question.evidence_prompt} onEvidenceChange={(evidence) => updateAnswerState({ evidence })} onFileChange={handleFileChange} onRemoveAttachment={() => updateAnswerState({ attachment: undefined })} />
            <AiCheckDisplay aiCheck={answer.aiCheck} />
            <div className="mt-6 pt-6 border-t border-slate-200 flex justify-end items-center gap-3">
                <button onClick={handleAiCheck} disabled={isAiChecking || !isAnswerValueProvided(answer.value)} className="px-4 py-2 rounded-lg font-semibold text-teal-700 bg-teal-100 border border-teal-200 hover:bg-teal-200/60 flex items-center gap-2 disabled:opacity-50">
                    {isAiChecking ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                    Verificar com IA
                </button>
                <button onClick={handleConfirm} disabled={!isDirty && initialAnswer.confirmed} className="px-6 py-2 rounded-lg font-semibold text-white bg-teal-600 hover:bg-teal-700 shadow-sm disabled:bg-slate-300">
                    {initialAnswer.confirmed ? 'Atualizar' : 'Confirmar'}
                </button>
            </div>
        </div>
    );
};

interface QuestionnaireProps {
    topic: Topic;
    questionsForTopic: Question[];
    answers: AnswersState;
    onAnswer: (questionId: string, answer: Answer) => void;
    questionnaireViewMode: 'detailed' | 'summary';
    allQuestions: Question[];
    allTopics: Topic[];
    isSearching: boolean;
}

const Questionnaire: React.FC<QuestionnaireProps> = ({ topic, questionsForTopic, answers, onAnswer, questionnaireViewMode, allQuestions, allTopics, isSearching }) => {
    if (questionnaireViewMode === 'summary') {
        return <SummaryView allQuestions={allQuestions} allTopics={allTopics} answers={answers} onAnswer={onAnswer} />;
    }
    if (questionsForTopic.length === 0) {
        return (
            <div className="w-full bg-white rounded-xl shadow-lg p-8 flex flex-col items-center justify-center text-center h-full border border-slate-200">
                <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-slate-400 mb-4"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                <h2 className="text-2xl font-bold text-slate-800">{isSearching ? 'Nenhum resultado para a busca' : 'Nenhuma pergunta encontrada'}</h2>
                <p className="mt-2 text-slate-600">{isSearching ? "Tente refinar sua busca ou alterar os filtros." : "Não há perguntas para os filtros selecionados neste tópico."}</p>
            </div>
        );
    }
    return (
        <div className="w-full space-y-6">
            {questionsForTopic.map((question: Question) => (
                <QuestionCard
                    key={question.id}
                    question={question}
                    initialAnswer={answers[question.id] ?? { value: null, evidence: '', confirmed: false }}
                    onAnswer={onAnswer}
                    isSearching={isSearching}
                />
            ))}
        </div>
    );
};

export default Questionnaire;