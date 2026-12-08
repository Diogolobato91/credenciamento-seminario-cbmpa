# Credenciamento — Seminário de Segurança Contra Incêndio e Emergências (CBMPA / DGSCI)

Sistema web de credenciamento e check-in de participantes desenvolvido para o **Seminário de Segurança Contra Incêndio e Emergências – Edição 2026**, realizado em **29 de junho de 2026**, no **Auditório IGEPPS**, em **Belém/PA**.

O evento foi promovido pelo **Corpo de Bombeiros Militar do Pará (CBMPA)**, por intermédio do **Departamento-Geral de Segurança Contra Incêndios e Emergências (DGSCI)**, abordando as atualizações da **Instrução Técnica nº 01 — Procedimentos Administrativos** e a apresentação da **Instrução Técnica nº 12 – Parte VI (SAVE)**.

---

## 🎯 Funcionalidades

- **Check-in ágil na recepção:** o participante informa o nome, a equipe do CBMPA realiza a busca em tempo real e registra a presença.
- **Painel administrativo:** acompanhamento de inscritos, confirmados e exportação de listas/relatórios em PDF.
- **Integração com Supabase:** persistência e sincronização dos registros de credenciamento.

---

## 🛠️ Tecnologias

- **React 19** + **TypeScript**
- **TanStack Start** & **TanStack Router**
- **Tailwind CSS** + **shadcn/ui**
- **Supabase**
- **jsPDF** / **Recharts**

---

## ⚙️ Como executar localmente

1. Copie o arquivo de exemplo de variáveis de ambiente:
   ```bash
   cp .env.example .env
   ```
2. Preencha as credenciais do seu projeto Supabase no `.env`.
3. Instale as dependências e inicie o servidor:
   ```bash
   npm install
   npm run dev
   ```
