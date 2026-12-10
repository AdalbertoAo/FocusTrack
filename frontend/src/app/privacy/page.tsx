import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Política de Privacidade | FocusTrack",
  description: "Como o FocusTrack recolhe, utiliza, protege e elimina os teus dados.",
};

const sectionClass = "space-y-3";
const headingClass = "text-lg font-semibold text-[#e5e7eb]";
const paragraphClass = "leading-7 text-[#b7c2d1]";
const listClass = "list-disc space-y-2 pl-6 leading-7 text-[#b7c2d1]";

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#0b0f17] px-5 py-10 text-[#e5e7eb] sm:px-8 sm:py-16">
      <article className="mx-auto max-w-3xl space-y-10">
        <header className="space-y-4 border-b border-white/10 pb-8">
          <Link
            href="/login"
            className="text-sm text-[#a5a6ff] underline-offset-4 hover:underline"
          >
            Voltar ao FocusTrack
          </Link>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Política de Privacidade
          </h1>
          <p className={paragraphClass}>Última atualização: 10 de dezembro de 2026</p>
          <p className={paragraphClass}>
            Esta política explica como o FocusTrack trata os dados usados para planear estudos,
            acompanhar sessões de foco e sincronizar sessões com o Google Calendar.
          </p>
          <p className={paragraphClass}>
            O FocusTrack é operado por Adalberto Silvestre, com contacto em Angola. Para questões
            sobre privacidade, utiliza o email de contacto indicado no final desta página.
          </p>
        </header>

        <section className={sectionClass}>
          <h2 className={headingClass}>Dados que tratamos</h2>
          <ul className={listClass}>
            <li>
              <strong className="text-[#e5e7eb]">Conta:</strong> identificador da conta,
              endereço de email, nome e imagem de perfil disponibilizados durante o login Google
              através do Supabase Auth.
            </li>
            <li>
              <strong className="text-[#e5e7eb]">Perfil e preferências:</strong> fuso horário,
              preferências do temporizador Pomodoro e definições da aplicação.
            </li>
            <li>
              <strong className="text-[#e5e7eb]">Dados de estudo:</strong> frentes, tópicos,
              objetivos, sessões planeadas, notas que escolhas guardar e registos de utilização
              do temporizador.
            </li>
            <li>
              <strong className="text-[#e5e7eb]">Google Calendar:</strong> identificador e nome
              do calendário escolhido, identificadores dos eventos sincronizados e os dados das
              sessões que colocas no calendário, como título, descrição, data e hora.
            </li>
          </ul>
        </section>

        <section className={sectionClass}>
          <h2 className={headingClass}>Como usamos os dados do Google</h2>
          <p className={paragraphClass}>
            Com a tua autorização, o FocusTrack consulta a lista dos teus calendários para
            encontrar ou criar um calendário secundário chamado “Estudos”. Usa esse calendário
            para criar, atualizar ou remover eventos correspondentes às sessões que sincronizas.
            A aplicação não lê o conteúdo dos teus eventos pessoais noutros calendários.
          </p>
          <p className={paragraphClass}>
            O token de renovação do Google usado para manter a sincronização é guardado cifrado na
            base de dados do backend. Os dados obtidos pelas APIs Google são usados apenas para
            disponibilizar as funcionalidades que pediste; não são vendidos, usados para
            publicidade nem usados para treinar modelos de inteligência artificial. A utilização
            e transferência de dados recebidos das APIs Google respeita a{" "}
            <a
              className="text-[#a5a6ff] underline underline-offset-4"
              href="https://developers.google.com/terms/api-services-user-data-policy"
              rel="noreferrer"
              target="_blank"
            >
              Política de Dados do Utilizador dos Serviços API Google
            </a>
            , incluindo os requisitos de utilização limitada.
          </p>
        </section>

        <section className={sectionClass}>
          <h2 className={headingClass}>Finalidades e armazenamento</h2>
          <p className={paragraphClass}>
            Tratamos estes dados para autenticar a tua conta, guardar as tuas preferências,
            apresentar o teu plano e métricas de estudo e sincronizar sessões com o calendário
            que autorizaste. A sessão de autenticação e as preferências iniciais podem ser
            guardadas no armazenamento local do browser para manter a sessão e concluir o
            onboarding.
          </p>
          <p className={paragraphClass}>
            Os dados da aplicação são armazenados em serviços Supabase. O frontend é servido pela
            Vercel e o backend pela Render; estes fornecedores processam dados técnicos
            necessários para alojar e operar o serviço. O Google processa os dados necessários à
            autenticação e às operações de calendário. Estes fornecedores tratam dados segundo
            as respetivas políticas e condições.
          </p>
        </section>

        <section className={sectionClass}>
          <h2 className={headingClass}>Partilha e segurança</h2>
          <p className={paragraphClass}>
            Não vendemos dados pessoais. Só os partilhamos com os fornecedores acima na medida
            necessária para operar o FocusTrack e fornecer as integrações que escolheste.
            Aplicamos controlos de acesso e ciframos o token de renovação do Google antes de o
            guardar. Nenhum método de transmissão ou armazenamento pode ser garantido como
            totalmente seguro.
          </p>
        </section>

        <section className={sectionClass}>
          <h2 className={headingClass}>Retenção, acesso e eliminação</h2>
          <p className={paragraphClass}>
            Mantemos os dados enquanto a conta for utilizada. Para pedir acesso, correção ou
            eliminação dos dados da tua conta, contacta-nos pelo email abaixo. Após confirmar o
            pedido, os dados da conta e os respetivos registos associados serão removidos dos
            sistemas ativos; cópias de segurança dos fornecedores poderão permanecer durante os
            períodos normais de retenção desses serviços.
          </p>
          <p className={paragraphClass}>
            Também podes revogar o acesso do FocusTrack nas definições de segurança da tua Conta
            Google. A revogação impede novas sincronizações; os eventos já criados pelo
            FocusTrack podem continuar no teu Google Calendar e, se necessário, devem ser
            removidos diretamente no calendário.
          </p>
        </section>

        <section className={sectionClass}>
          <h2 className={headingClass}>Alterações e contacto</h2>
          <p className={paragraphClass}>
            Podemos atualizar esta política quando as funcionalidades ou práticas de tratamento
            mudarem. A versão atual estará sempre disponível nesta página.
          </p>
          <p className={paragraphClass}>
            Para questões ou pedidos relacionados com privacidade, contacta{" "}
            <a
              className="text-[#a5a6ff] underline underline-offset-4"
              href="mailto:4dalbertosil@gmail.com"
            >
              4dalbertosil@gmail.com
            </a>
            .
          </p>
        </section>

        <footer className="flex flex-wrap gap-5 border-t border-white/10 pt-6 text-sm text-[#a3a8b7]">
          <Link href="/login" className="text-[#a5a6ff] underline-offset-4 hover:underline">
            FocusTrack
          </Link>
          <Link href="/terms" className="text-[#a5a6ff] underline-offset-4 hover:underline">
            Termos de Serviço
          </Link>
        </footer>
      </article>
    </main>
  );
}
