export const COMMUNITY_RESPONSIBILITY_CONSENT_TYPE =
  "COMMUNITY_RESPONSIBILITY_QUIZ";
export const COMMUNITY_RESPONSIBILITY_VERSION = "1.0";

export interface ResponsibilityOption {
  id: string;
  label: string;
}

export interface ResponsibilityQuestion {
  id: string;
  title: string;
  description: string;
  options: ResponsibilityOption[];
  ruleSummary: string;
}

export const COMMUNITY_RESPONSIBILITY_QUESTIONS: ResponsibilityQuestion[] = [
  {
    id: "purpose",
    title: "1. Qual é a finalidade principal do Feed da Comunidade?",
    description:
      "Alinhamento sobre o propósito das publicações no espaço compartilhado.",
    options: [
      {
        id: "a",
        label:
          "Fazer propaganda externa, divulgar links promocionais ou vender suplementos e produtos.",
      },
      {
        id: "b",
        label:
          "Compartilhar fotos, conquistas e informações do processo de emagrecimento para motivar e apoiar os participantes com respeito.",
      },
      {
        id: "c",
        label:
          "Substituir as consultas médicas e solicitar alterações de prescrição pelos comentários.",
      },
    ],
    ruleSummary:
      "O feed existe para compartilhar conquistas, fotos e vivências do processo com apoio mútuo — nunca para spam, vendas ou substituição do acompanhamento clínico.",
  },
  {
    id: "photos",
    title:
      "2. Ao publicar fotos (refeições, treinos, rotina ou evolução), qual cuidado é obrigatório?",
    description: "Responsabilidade no compartilhamento de imagens.",
    options: [
      {
        id: "a",
        label:
          "Publicar apenas fotos próprias ou autorizadas, adequadas ao ambiente clínico, sem exposição indevida, conteúdo ofensivo ou imagem de terceiros sem permissão.",
      },
      {
        id: "b",
        label:
          "Compartilhar fotos de outras pessoas, documentos ou receitas médicas com dados pessoais visíveis sem autorização.",
      },
      {
        id: "c",
        label:
          "Postar qualquer imagem sem verificar privacidade, direitos de imagem ou adequação ao grupo.",
      },
    ],
    ruleSummary:
      "Compartilhe somente imagens próprias ou autorizadas, adequadas ao ambiente clínico e livres de dados sensíveis ou fotos de terceiros sem consentimento.",
  },
  {
    id: "comments",
    title:
      "3. Como devem ser feitos os comentários e interações nas publicações de outros participantes?",
    description: "Convivência respeitosa e proteção da privacidade.",
    options: [
      {
        id: "a",
        label:
          "Com comparações depreciativas, julgamentos sobre o corpo alheio ou críticas agressivas.",
      },
      {
        id: "b",
        label:
          "Revelando informações pessoais, nome civil ou dados clínicos privados de outros pacientes.",
      },
      {
        id: "c",
        label:
          "Com respeito, empatia e incentivo, sem ofensas, assédio, spam ou exposição de dados privados.",
      },
    ],
    ruleSummary:
      "Todos os comentários devem preservar o respeito, a empatia e a privacidade, sendo proibidos ofensas, julgamentos, assédio e exposição de dados pessoais.",
  },
  {
    id: "clinical_safety",
    title:
      "4. Sobre medicamentos, doses do protocolo e dúvidas clínicas individuais no feed:",
    description: "Segurança clínica e prevenção de automedicação.",
    options: [
      {
        id: "a",
        label:
          "Participantes podem recomendar ajustes de dose ou indicar medicamentos uns aos outros nos comentários.",
      },
      {
        id: "b",
        label:
          "É proibido prescrever, alterar doses ou indicar medicamentos sem autorização médica; dúvidas clínicas individuais devem ser tratadas com o médico responsável.",
      },
      {
        id: "c",
        label:
          "É permitido anunciar, trocar ou comercializar medicações entre os membros do feed.",
      },
    ],
    ruleSummary:
      "Não é permitido prescrever, ajustar doses, indicar ou comercializar medicamentos no feed; condutas individuais pertencem ao acompanhamento médico.",
  },
  {
    id: "accountability",
    title:
      "5. Sobre a responsabilidade pessoal pelo que é publicado e a atuação da moderação:",
    description: "Compromisso individual e cumprimento das regras da comunidade.",
    options: [
      {
        id: "a",
        label:
          "Cada usuário é responsável pelas fotos e comentários que publica; conteúdos que infrinjam as regras podem ser denunciados, ocultados ou removidos e o acesso pode ser restringido.",
      },
      {
        id: "b",
        label:
          "Não há moderação no feed e nenhuma publicação pode ser ocultada ou removida.",
      },
      {
        id: "c",
        label:
          "Apenas o administrador é responsável pelos textos e imagens enviados pelos usuários.",
      },
    ],
    ruleSummary:
      "Cada participante responde pelas fotos e comentários que envia; infrações estão sujeitas à moderação, remoção de conteúdo e restrição de acesso.",
  },
];

export const COMMUNITY_RESPONSIBILITY_DECLARATION =
  "Declaro que li e compreendi as regras do Feed da Comunidade, que utilizarei este espaço apenas para compartilhar fotos, conquistas e informações do processo de forma respeitosa e segura, e assumo total responsabilidade pelas imagens e comentários que eu publicar.";

export const CONSENT_TYPE_LABELS: Record<string, string> = {
  TERMS_OF_USE: "Termos de Uso da Plataforma",
  PRIVACY_POLICY: "Política de Privacidade",
  HEALTH_DATA_LGPD: "Consentimento de Dados de Saúde (LGPD)",
  COMMUNITY_RULES: "Regras Gerais da Comunidade",
  COMMUNITY_RESPONSIBILITY_QUIZ:
    "Questionário de Responsabilidade do Feed (Fotos e Comentários)",
};
