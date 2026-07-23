import { GraduationCap } from "lucide-react";
import Link from "next/link";

export const metadata = {
  title: "Politica de Privacidad — CampusBot UTI",
};

export default function PrivacidadPage() {
  return (
    <div
      style={{
        background: "var(--bg-primary)",
        minHeight: "100vh",
        color: "var(--text-primary)",
        fontFamily: "'Inter', system-ui, sans-serif",
      }}
    >
      {/* Header */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "12px 20px",
          borderBottom: "1px solid var(--border-subtle)",
          background: "var(--header-bg)",
          backdropFilter: "blur(20px)",
          position: "sticky",
          top: 0,
          zIndex: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: "var(--accent)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#fff",
            }}
          >
            <GraduationCap size={18} />
          </div>
          <span style={{ fontWeight: 700, fontSize: 14 }}>CampusBot — UTI</span>
        </div>
        <Link
          href="/"
          style={{
            fontSize: 13,
            color: "var(--accent)",
            textDecoration: "none",
            fontWeight: 500,
          }}
        >
          Volver al chat
        </Link>
      </header>

      {/* Content */}
      <main
        style={{
          maxWidth: 720,
          margin: "0 auto",
          padding: "40px 24px 80px",
          lineHeight: 1.7,
        }}
      >
        <h1
          style={{
            fontSize: "1.8rem",
            fontWeight: 700,
            marginBottom: 8,
          }}
        >
          Politica de Privacidad
        </h1>
        <p
          style={{
            color: "var(--text-secondary)",
            fontSize: 14,
            marginBottom: 32,
          }}
        >
          Ultima actualizacion: abril 2026
        </p>

        <Section title="1. Responsable del tratamiento">
          <p>
            La <strong>Universidad Tecnologica Indoamerica (UTI)</strong>, a
            traves de su Facultad de Ingenieria, es responsable del tratamiento
            de los datos personales recopilados mediante CampusBot, el asistente
            virtual institucional.
          </p>
        </Section>

        <Section title="2. Datos que recopilamos">
          <p>
            CampusBot puede solicitar de forma voluntaria los siguientes datos
            personales para brindarte una mejor atencion:
          </p>
          <ul>
            <li>Nombre completo</li>
            <li>Correo electronico</li>
            <li>Numero de telefono o WhatsApp</li>
            <li>Carrera de interes</li>
            <li>Universidad o institucion de origen</li>
          </ul>
          <p>
            Adicionalmente, se registran de forma automatica datos anonimos de
            uso como: plataforma utilizada (web, avatar o Telegram), fecha y hora
            de la consulta, y el contenido de las conversaciones con el fin de
            mejorar la calidad del servicio.
          </p>
        </Section>

        <Section title="3. Finalidad del tratamiento">
          <p>Los datos recopilados se utilizan exclusivamente para:</p>
          <ul>
            <li>
              <strong>Seguimiento academico:</strong> facilitar que un asesor de
              admisiones pueda contactarte si lo solicitas.
            </li>
            <li>
              <strong>Analitica interna:</strong> comprender las consultas mas
              frecuentes para mejorar la informacion disponible.
            </li>
            <li>
              <strong>Mejora del servicio:</strong> optimizar las respuestas del
              asistente virtual con base en datos anonimizados.
            </li>
          </ul>
        </Section>

        <Section title="4. Confidencialidad">
          <p>
            Tus datos personales son tratados de forma <strong>confidencial</strong>.
            No se comparten, venden ni transfieren a terceros ajenos a la UTI.
            Solo el equipo autorizado de admisiones y coordinacion academica
            tiene acceso a la informacion proporcionada.
          </p>
        </Section>

        <Section title="5. Anonimizacion y estadisticas">
          <p>
            Los datos pueden ser utilizados de forma <strong>anonima y agregada</strong>{" "}
            para generar estadisticas de uso, reportes internos y mejoras al
            sistema. En ningun caso se publicaran datos que permitan identificar
            a un usuario individual.
          </p>
        </Section>

        <Section title="6. Derechos del usuario">
          <p>Como usuario, tienes derecho a:</p>
          <ul>
            <li>
              <strong>Acceso:</strong> solicitar que informacion tuya ha sido
              almacenada.
            </li>
            <li>
              <strong>Rectificacion:</strong> corregir datos inexactos.
            </li>
            <li>
              <strong>Eliminacion:</strong> solicitar la eliminacion de tus datos
              personales de nuestros registros.
            </li>
          </ul>
          <p>
            Para ejercer estos derechos, puedes contactar a la Secretaria de la
            Carrera de Ingenieria Industrial de la UTI, sede Quito.
          </p>
        </Section>

        <Section title="7. Alcance">
          <p>
            Esta politica aplica a todas las plataformas donde opera CampusBot:
          </p>
          <ul>
            <li>Chatbot web (campus-bot.indoamericatech.com)</li>
            <li>Avatar virtual con voz (Amel)</li>
            <li>Bot de Telegram (@campusbot_uti_bot)</li>
          </ul>
        </Section>

        <Section title="8. Consentimiento">
          <p>
            Al utilizar CampusBot en cualquiera de sus plataformas, aceptas los
            terminos descritos en esta politica:
          </p>
          <ul>
            <li>
              <strong>Chatbot web:</strong> se requiere aceptar explicitamente
              esta politica antes de poder utilizar el servicio.
            </li>
            <li>
              <strong>Avatar virtual (Amel):</strong> al presionar
              &quot;Entendido, continuar&quot; aceptas esta politica y el uso
              anonimo de las conversaciones para mejorar el servicio.
            </li>
            <li>
              <strong>Telegram (@campusbot_uti_bot):</strong> al enviar un
              mensaje al bot, aceptas implicitamente esta politica. Las
              conversaciones pueden ser utilizadas de forma anonima para mejorar
              la calidad del servicio.
            </li>
          </ul>
          <p>
            Puedes optar por no proporcionar datos personales adicionales; en ese
            caso, el asistente funcionara normalmente pero sin personalizacion ni
            seguimiento.
          </p>
        </Section>

        <div
          style={{
            marginTop: 48,
            padding: "16px 20px",
            borderRadius: 12,
            background: "var(--bg-glass)",
            border: "1px solid var(--border-subtle)",
            fontSize: 13,
            color: "var(--text-secondary)",
            textAlign: "center",
          }}
        >
          Universidad Tecnologica Indoamerica — Facultad de Ingenieria
          <br />
          Quito, Ecuador
        </div>
      </main>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section style={{ marginBottom: 28 }}>
      <h2
        style={{
          fontSize: "1.1rem",
          fontWeight: 600,
          marginBottom: 8,
          color: "var(--accent)",
        }}
      >
        {title}
      </h2>
      <div
        style={{
          fontSize: 15,
          color: "var(--text-secondary)",
        }}
      >
        {children}
      </div>
    </section>
  );
}
