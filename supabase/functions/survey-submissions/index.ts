import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SURVEY_KEY = "reconocimientos-2026";
const MAX_TEXT = 500;
const RESULTS_PAGE_SIZE = 25;
const AGGREGATE_PAGE_SIZE = 500;
const MAX_RESULTS_PAGE = Math.floor(2 ** 31 / RESULTS_PAGE_SIZE);
const OPTIONS: Record<string, string[]> = {
  "ortodoncista": [
    "INSIGNARES ARANA INGRID MARIA",
    "LINCE VIDES FANNY ELVIRA",
    "MEDINA MARQUEZ EDUARDO",
    "PATERNINA HERNANDEZ ADOLFO",
    "RAMIREZ GARCÍA JISETH",
    "RESTREPO FRANCO ANGELICA MARIA",
    "VARGAS ESPINOSA GERMÁN"
  ],
  "odontopediatra": [
    "ALFARO ZOLA LIZELIA MARGARITA",
    "CACERES MATTA SANDRA VIVIANA",
    "CARMONA LUIS EDUARDO",
    "GOMEZ RAMIREZ SANDRA PATRICIA",
    "GUARDO VERGARA CESAR AUGUSTO",
    "LLAMAS GARCIA JOSE IGNACIO",
    "MARTELO GOMÉZ PIEDAD",
    "PEREZ TRESPALACIOS GLORIA E.",
    "PLAZAS ROMAN JAIME ENRIQUE",
    "RAMOS MARTÍNEZ KETTY"
  ],
  "endodoncista": [
    "ALVEAR PÉREZ JAVIER IGNACIO",
    "BARCHA DEMETRIO",
    "BURGOS FUENTES TERESA",
    "COVO MORALES EDUARDO E.",
    "FLOREZ ARIZA JOSE ELIAS",
    "OSORIO CABARCAS GISELLA ISABEL",
    "RAMOS MANOTAS JACOBO",
    "VELASCO ZÚÑIGA GUSTAVO"
  ],
  "rehabilitador_oral": [
    "ABDALA ESCOBAR AIZAR",
    "ARIZA MARTINEZ STEPHANYE",
    "BERROCAL RIVAS JAIRO A.",
    "CARVAJAL CABRALES KATHERINE",
    "CASTILLO TOVAR LAURA",
    "CUADRO CAUSIL ALFONSO",
    "HERRERA DIAZ PAOLA",
    "MADRID TRONCONIS CRISTIAN",
    "MATSON ROBLES ÁLVARO ANDRÉS",
    "MENDEZ SILVA JAVIER HENRIQUE",
    "MORALES VILLA LUIS MIGUEL",
    "OSORIO FERNÁNDEZ MARIA CLAUDIA",
    "REALES GUTIERREZ YURANIS",
    "TORRES REYES LIDIS MARINA"
  ],
  "periodoncista": [
    "ACOSTA RAISH HABED EDUARDO",
    "BENEDETTI ANGULO GUIDO A.",
    "CRESCENTE PERTUZ NATALIA ANDREA",
    "DÍAZ CABALLERO ANTONIO",
    "PORRAS MENDOZA KARINA",
    "PULIDO ROZO MIRIAM M.",
    "RICO VELASCO DAVID ALBERTO",
    "ROVIRA ORTIZ CARMEN JULIA",
    "VEGA GUTIERREZ MARYURY"
  ],
  "cirujano": [
    "BUELVAS ACOSTA RODRIGO",
    "CANTILLO PALLARES OSWALDO",
    "GRANOBLES SEGOVIA ANTONIO JOSÉ",
    "GUZMAN DE AVILA JAIME",
    "HARRIS RICARDO JONATHAN",
    "LEOTAU JHON FIDEL",
    "LOPEZ APARICIO ERICH BAYRON",
    "PEREZ BENAVIDES JORGE",
    "PUELLO DEL RIO EDWIN",
    "RÓDRIGUEZ VARGAS FEDERICO V."
  ],
  "semiologo": [
    "ÁLVAREZ VILLADIEGO PATRICIA",
    "CARBONEL MUÑOZ ZOILA",
    "CARMONA LORDUY MARTHA C.",
    "HIGUERA BLANCO JULIAN",
    "JIMENEZ MALAGON MARIA DEL C.",
    "OROZCO ARIZA JOSÉ DE JESÚS",
    "TETAY SALGADO SINDY",
    "TORRES OSORIO LENIN",
    "VERGARA HERNANDEZ CLARA INÉS"
  ],
  "coordinador_clinica": [
    "COVO MORALES EDUARDO E.",
    "DÍAZ CABALLERO ANTONIO",
    "MORALES VILLA LUIS MIGUEL",
    "PÉREZ TRESPALACIOS GLORIA E.",
    "BENEDETTI ANGULO GUIDO A.",
    "RAMOS MANOTAS JACOBO",
    "ÁLVAREZ VILLADIEGO PATRICIA",
    "ALVEAR PÉREZ JAVIER IGNACIO",
    "VEGA GUTIERREZ MARYURY",
    "GUZMAN DE AVILA JAIME",
    "PEREZ BENAVIDES JORGE",
    "RESTREPO FRANCO ANGELICA MARIA",
    "ABDALA ESCOBAR AIZAR",
    "JIMENEZ MALAGON MARIA DEL C."
  ]
};
const TEXT_FIELDS = ["docente","docente_didactico","docente_colaborador","docente_inspirador","docente_paciente","docente_calidad_humana","docente_deja_huella"];
const ALL_FIELDS = [...Object.keys(OPTIONS), ...TEXT_FIELDS];
const cors = (req: Request) => {
  const origin = req.headers.get("Origin") || "";
  const allowed = origin === "https://odontoudec.online" ||
    /^https:\/\/deploy-preview-\d+--odontoudec\.netlify\.app$/.test(origin);
  return {
    "Access-Control-Allow-Origin": allowed ? origin : "https://odontoudec.online",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin"
  };
};
const reply = (req: Request, body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json", "Cache-Control": "no-store" } });

function receipt(submission: { id: string; submitted_at: string } | null) {
  return submission ? { id: submission.id, submitted_at: submission.submitted_at } : null;
}

function validateAnswers(input: unknown): { ok: true; answers: Record<string,string> } | { ok: false; error: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok:false, error:"Respuestas inválidas." };
  const source = input as Record<string, unknown>;
  if (Object.keys(source).length !== ALL_FIELDS.length || ALL_FIELDS.some(k => !(k in source))) {
    return { ok:false, error:"Debes completar todas las categorías de la encuesta." };
  }
  const answers: Record<string,string> = {};
  for (const [key, allowed] of Object.entries(OPTIONS)) {
    const value = source[key];
    if (typeof value !== "string" || !allowed.includes(value)) return { ok:false, error:"Hay una selección no válida. Actualiza la encuesta e inténtalo de nuevo." };
    answers[key] = value;
  }
  for (const key of TEXT_FIELDS) {
    const value = typeof source[key] === "string" ? source[key].trim().replace(/\s+/g," ") : "";
    if (value.length < 2 || value.length > MAX_TEXT) return { ok:false, error:"Cada respuesta escrita debe tener entre 2 y 500 caracteres." };
    answers[key] = value;
  }
  return { ok:true, answers };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return reply(req,{error:"Método no permitido."},405);
  try {
    const authorization = req.headers.get("Authorization") || "";
    const token = authorization.replace(/^Bearer\s+/i,"").trim();
    if (!token) return reply(req,{error:"Inicia sesión para continuar."},401);

    const url = Deno.env.get("SUPABASE_URL");
    let secret = Deno.env.get("SUPABASE_SECRET_KEY") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!secret) {
      const secretMap = Deno.env.get("SUPABASE_SECRET_KEYS");
      if (secretMap) {
        try { secret = JSON.parse(secretMap).default || ""; } catch { secret = ""; }
      }
    }
    if (!url || !secret) throw new Error("Falta configuración segura de Supabase.");
    const admin = createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:{user},error:authError} = await admin.auth.getUser(token);
    if (authError || !user) return reply(req,{error:"La sesión no es válida. Vuelve a iniciar sesión."},401);

    const body = await req.json().catch(()=>null);
    if (!body || typeof body !== "object" || Array.isArray(body)) return reply(req,{error:"Solicitud inválida."},400);

    const findSubmission = () => admin.from("survey_submissions").select("id,submitted_at")
      .eq("survey_key",SURVEY_KEY).eq("user_id",user.id).maybeSingle();

    if (body.action === "status") {
      const [{data:submission,error:submissionError},{data:role,error:roleError}] = await Promise.all([
        findSubmission(),
        admin.from("user_roles").select("role").eq("user_id",user.id).maybeSingle()
      ]);
      if (submissionError) throw submissionError;
      if (roleError) throw roleError;
      return reply(req,{ok:true,submitted:!!submission,receipt:receipt(submission),is_admin:role?.role === "admin"});
    }

    if (body.action === "submit") {
      const checked = validateAnswers(body.answers);
      if (!checked.ok) return reply(req,{error:checked.error},400);
      const {data:profile,error:profileError} = await admin.from("profiles").select("id").eq("id",user.id).maybeSingle();
      if (profileError) throw profileError;
      if (!profile) return reply(req,{error:"Completa primero tu perfil de estudiante para participar."},403);

      const {data:submission,error:insertError} = await admin.from("survey_submissions").insert({
        survey_key:SURVEY_KEY,user_id:user.id,answers:checked.answers
      }).select("id,submitted_at").single();
      if (insertError?.code === "23505") {
        const {data:existing,error:readError} = await findSubmission();
        if (readError || !existing) throw readError || insertError;
        return reply(req,{error:"Tu cuenta ya registró una respuesta en esta encuesta.",receipt:receipt(existing)},409);
      }
      if (insertError) throw insertError;
      if (!submission) throw new Error("La base de datos no devolvió constancia del registro.");
      return reply(req,{ok:true,message:"Tu participación quedó registrada.",receipt:receipt(submission)},201);
    }

    if (body.action === "admin_results" || body.action === "admin_aggregate") {
      const {data:role,error:roleError} = await admin.from("user_roles").select("role").eq("user_id",user.id).maybeSingle();
      if (roleError) throw roleError;
      if (role?.role !== "admin") return reply(req,{error:"No tienes permisos para consultar los resultados."},403);
      if (body.action === "admin_aggregate") {
        const snapshot = new Date().toISOString();
        const {count:total,error:countError} = await admin.from("survey_submissions")
          .select("id",{count:"exact",head:true}).eq("survey_key",SURVEY_KEY).lte("submitted_at",snapshot);
        if (countError || total === null) throw countError || new Error("No se pudo contar las participaciones.");
        const tallies = Object.fromEntries(Object.entries(OPTIONS).map(([key, values]) =>
          [key, Object.fromEntries(values.map(value => [value, 0]))]));
        for (let offset = 0; offset < total;) {
          const {data:rows,error:readError} = await admin.from("survey_submissions")
            .select("answers").eq("survey_key",SURVEY_KEY).lte("submitted_at",snapshot)
            .order("submitted_at",{ascending:false}).order("id",{ascending:false})
            .range(offset,Math.min(total,offset + AGGREGATE_PAGE_SIZE) - 1);
          if (readError) throw readError;
          if (!rows?.length) throw new Error("El recuento de respuestas cambió durante la consulta.");
          for (const row of rows) {
            for (const [key, choices] of Object.entries(tallies)) {
              const choice = row.answers?.[key];
              if (Object.hasOwn(choices,choice)) choices[choice]++;
            }
          }
          offset += rows.length;
        }
        const categories = Object.entries(tallies).map(([key, counts]) => ({
          id:key, answered:Object.values(counts).reduce((sum,count) => sum + count,0),
          choices:Object.entries(counts).map(([label,count]) => ({label,count}))
            .sort((a,b) => b.count - a.count || a.label.localeCompare(b.label,"es"))
        }));
        return reply(req,{ok:true,survey_key:SURVEY_KEY,total,captured_at:snapshot,categories});
      }
      const page = body.page;
      if (page !== undefined && (!Number.isSafeInteger(page) || page < 1 || page > MAX_RESULTS_PAGE)) {
        return reply(req,{error:"La página solicitada no es válida."},400);
      }

      // Existing website and MCP clients omit the page parameter.
      const snapshot = new Date().toISOString();
      const {count:total,error:countError} = await admin.from("survey_submissions")
        .select("id",{count:"exact",head:true}).eq("survey_key",SURVEY_KEY).lte("submitted_at",snapshot);
      if (countError || total === null) throw countError || new Error("No se pudo contar las participaciones.");
      const effectivePage = page === undefined ? null : Math.min(page,Math.max(1,Math.ceil(total / RESULTS_PAGE_SIZE)));
      let offset = effectivePage === null ? 0 : (effectivePage - 1) * RESULTS_PAGE_SIZE;
      const results = [];
      const end = effectivePage === null ? total : Math.min(total,offset + RESULTS_PAGE_SIZE);
      while (offset < end) {
        const {data:rows,error:readError} = await admin.from("survey_submissions")
          .select("id,user_id,answers,submitted_at").eq("survey_key",SURVEY_KEY).lte("submitted_at",snapshot)
          .order("submitted_at",{ascending:false}).order("id",{ascending:false})
          .range(offset,Math.min(end,offset + RESULTS_PAGE_SIZE) - 1);
        if (readError) throw readError;
        if (!rows?.length) throw new Error("El recuento de respuestas cambió durante la consulta.");
        const ids = [...new Set(rows.map(row => row.user_id))];
        const {data:profiles,error:profilesError} = await admin.from("profiles")
          .select("id,display_name,semester,public_id").in("id",ids);
        if (profilesError) throw profilesError;
        const byId = new Map((profiles || []).map(profile => [profile.id,profile]));
        results.push(...rows.map(row => ({
          ...row,
          student: byId.get(row.user_id) || {display_name:"Perfil no disponible",semester:null,public_id:null}
        })));
        offset += rows.length;
      }
      return reply(req,{ok:true,results,total,page:effectivePage,page_size:RESULTS_PAGE_SIZE});
    }
    return reply(req,{error:"Acción no reconocida."},400);
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : null;
    console.error("survey-submissions:",typeof code === "string" && /^[A-Z0-9]{5,8}$/.test(code) ? code : "INTERNAL");
    return reply(req,{error:"No pudimos procesar la solicitud. Inténtalo nuevamente."},500);
  }
});
