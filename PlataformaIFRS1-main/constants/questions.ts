// constants/questions.ts
import { Question, Topic } from '../types';
import { FileCheck2, Users, TrendingUp, ShieldAlert, Gauge, GitMerge } from 'lucide-react';
import type { LucideProps } from 'lucide-react';


export const ALL_QUESTIONS: Question[] = [
  // --- Requisitos Gerais ---
  {
    id: 'RG1.1',
    topic: 'Requisitos Gerais',
    subtopic: 'Divulgação Integrada',
    text: 'O relatório IFRS S1 está em conformidade com as Demonstrações Financeiras (DFs), sendo ambos referentes à mesma entidade reportadora e às mesmas organizações subsidiárias?',
    type: 'boolean',
    evidence_prompt: 'Confirme o nome da entidade reportadora e as DFs relacionadas. Forneça evidências (ex: trecho do relatório) que comprovem a consistência.',
    reference: 'IFRS S1, §20',
    reference_text: "20 An entity's sustainability-related financial disclosures shall be for the same reporting entity as the related financial statements (see paragraph B38).",
    priority: 'moderate',
  },
  // ... (o resto do array ALL_QUESTIONS continua aqui, sem alterações)
  {
    id: 'FC6.1',
    topic: 'Fontes de Orientação e Conformidade',
    subtopic: 'Declaração de Conformidade',
    text: 'A entidade faz uma declaração explícita e sem reservas de conformidade com os IFRS Sustainability Disclosure Standards?',
    type: 'boolean',
    evidence_prompt: 'Anexe a declaração de conformidade exata, conforme publicada no relatório.',
    reference: 'IFRS S1, §72',
    reference_text: "72 An entity whose sustainability-related financial disclosures comply with all the requirements of IFRS Sustainability Disclosure Standards shall make an explicit and unreserved statement of compliance. An entity shall not describe sustainability-related financial disclosures as complying with IFRS Sustainability Disclosure Standards unless they comply with all the requirements of IFRS Sustainability Disclosure Standards.",
    priority: 'moderate',
  }
];

const TOPIC_ICONS: { [key: string]: React.FC<LucideProps> } = {
  'Requisitos Gerais': FileCheck2,
  'Governança': Users,
  'Estratégia': TrendingUp,
  'Gestão de Riscos': ShieldAlert,
  'Métricas e Metas': Gauge,
  'Fontes de Orientação e Conformidade': GitMerge,
};

const uniqueTopics = [...new Set(ALL_QUESTIONS.map(q => q.topic))];

export const APP_TOPICS: Topic[] = uniqueTopics.map((topicName: string) => ({
    name: topicName,
    icon: TOPIC_ICONS[topicName] || FileCheck2,
}));
