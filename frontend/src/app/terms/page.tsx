import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Termos de Serviço | FocusTrack",
  description: "Termos de utilização do FocusTrack.",
};

const sectionClass = "space-y-3";
const headingClass = "text-lg font-semibold text-[#e5e7eb]";
const paragraphClass = "leading-7 text-[#b7c2d1]";
const listClass = "list-disc space-y-2 pl-6 leading-7 text-[#b7c2d1]";

export default function TermsOfServicePage() {
  return (
    <main className="min-h-screen bg-[#0b0f17] px-5 py-10 text-[#e5e7eb] sm:px-8 sm:py-16">
      <article className="mx-auto max-w-3xl space-y-10">
        <header className="space-y-4 border-b border-white/10 pb-8">
          <Link
            href="/"
            className="text-sm text-[#a5a6ff] underline-offset-4 hover:underline"
          >
            Voltar ao FocusTrack
          </Link>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Termos de Serviço</h1>
          <p className={paragraphClass}>Última atualização: 10 de dezembro de 2026</p>
          <p className={paragraphClass}>
            Estes termos aplicam-se à utilização do FocusTrack, um serviço operado por Adalberto
            Silvestre, com contacto em Angola.
          </p>
        </header>

        <section className={sectionClass}>
          <h2 className={headingClass}>1. O serviço</h2>
          <p className={paragraphClass}>
            O FocusTrack disponibiliza ferramentas para organizar frentes e tópicos de estudo,
            planear sessões, registar períodos de foco e consultar métricas. A ligação ao Google
            Calendar é opcional e só é ativada com a tua autorização.
          </p>
        </section>

        <section className={sectionClass}>
          <h2 className={headingClass}>2. Conta e utilização</h2>
          <ul className={listClass}>
            <li>Inicia sessão com uma Conta Google válida e mantém as credenciais seguras.</li>
            <li>
              Fornece informações que tens autorização para usar e utiliza o serviço de forma
              legal e respeitosa.
            </li>
            <li>
              Não tentes interromper o serviço, contornar controlos de acesso ou aceder a dados
              de outras contas.
            </li>
          </ul>
        </section>

        <section className={sectionClass}>
          <h2 className={headingClass}>3. Conteúdo e Google Calendar</h2>
          <p className={paragraphClass}>
            Continuas responsável pelos dados de estudo e conteúdo que introduzes. Autorizas o
            FocusTrack a armazenar e processar esse conteúdo apenas na medida necessária para
            fornecer as funcionalidades da aplicação.
          </p>
          <p className={paragraphClass}>
            Se ligares o Google Calendar, autorizas o FocusTrack a criar e gerir eventos das
            sessões sincronizadas no calendário de estudo. Podes revogar o acesso nas definições
            da tua Conta Google. Eventos que já tenham sido criados podem permanecer no
            calendário e ter de ser removidos por ti.
          </p>
        </section>

        <section className={sectionClass}>
          <h2 className={headingClass}>4. Disponibilidade e alterações</h2>
          <p className={paragraphClass}>
            O FocusTrack está em desenvolvimento e as funcionalidades podem mudar ou ficar
            temporariamente indisponíveis. Não garantimos que o serviço esteja sempre disponível
            ou sem erros. Não uses a aplicação como única cópia de informação importante.
          </p>
          <p className={paragraphClass}>
            Podemos suspender o acesso quando for necessário proteger o serviço, os utilizadores
            ou cumprir obrigações legais. Podes deixar de utilizar o serviço e pedir a eliminação
            dos teus dados conforme descrito na{" "}
            <Link href="/privacy" className="text-[#a5a6ff] underline underline-offset-4">
              Política de Privacidade
            </Link>
            .
          </p>
        </section>

        <section className={sectionClass}>
          <h2 className={headingClass}>5. Serviços de terceiros</h2>
          <p className={paragraphClass}>
            O login e algumas funcionalidades dependem de serviços externos, incluindo Google,
            Supabase, Vercel e Render. A utilização desses serviços também está sujeita aos
            respetivos termos e políticas. O FocusTrack não controla a disponibilidade dos
            serviços externos.
          </p>
        </section>

        <section className={sectionClass}>
          <h2 className={headingClass}>6. Responsabilidade</h2>
          <p className={paragraphClass}>
            Na medida permitida pela lei aplicável, o FocusTrack é disponibilizado conforme
            existente e disponível. Nada nestes termos exclui direitos que não possam ser
            afastados por lei.
          </p>
        </section>

        <section className={sectionClass}>
          <h2 className={headingClass}>7. Lei aplicável e contacto</h2>
          <p className={paragraphClass}>
            Estes termos são interpretados segundo as leis aplicáveis em Angola, sem limitar
            direitos obrigatórios que possam aplicar-se no local onde resides.
          </p>
          <p className={paragraphClass}>
            Para questões sobre estes termos, contacta{" "}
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
          <Link href="/" className="text-[#a5a6ff] underline-offset-4 hover:underline">
            FocusTrack
          </Link>
          <Link href="/privacy" className="text-[#a5a6ff] underline-offset-4 hover:underline">
            Política de Privacidade
          </Link>
        </footer>
      </article>
    </main>
  );
}
