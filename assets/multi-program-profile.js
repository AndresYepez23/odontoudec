(() => {
  const db = window.ouSupabaseClient;
  const section = document.getElementById('programSection');
  if (!db || !section) return;

  const byId = id => document.getElementById(id);
  const selection = byId('studyProgram');
  const saveButton = byId('saveStudyProgram');
  const message = byId('studyProgramStatus');
  const otherMessage = byId('otherSubjectMessage');
  const form = byId('otherSubjectForm');
  const statuses = { pending: 'Pendiente', in_progress: 'En curso', approved: 'Aprobada', failed: 'No aprobada' };
  let user;
  let chosen = 'programa-odontologia';
  let programs = [];
  let entries = [];

  function showProgram() {
    const odont = chosen === 'programa-odontologia';
    byId('odontProgress').hidden = !odont;
    byId('otherProgramProgress').hidden = odont;
    if (odont) return;
    const guide = programs.find(program => program.slug === chosen);
    byId('otherProgramTitle').textContent = `Mis asignaturas · ${guide?.title || 'Programa'}`;
    byId('otherProgramGuide').href = guide?.path || '/universidad.html';
    void loadEntries();
  }

  function report(text) { otherMessage.textContent = text; }

  function render() {
    const list = byId('otherSubjectList');
    list.replaceChildren();
    const visible = entries.filter(entry => entry.program_slug === chosen);
    const approved = visible.filter(entry => entry.status === 'approved').length;
    byId('otherSubjectSummary').textContent = `${visible.length} asignaturas registradas · ${approved} aprobadas`;
    if (!visible.length) {
      const empty = document.createElement('p');
      empty.textContent = 'Aún no has agregado asignaturas para este programa.';
      list.append(empty);
    }
    for (const entry of visible) {
      const row = document.createElement('article');
      row.className = 'subject-row';
      const label = document.createElement('span');
      label.textContent = `${entry.subject_name} · Semestre ${entry.semester}`;
      const select = document.createElement('select');
      select.setAttribute('aria-label', `Estado de ${entry.subject_name}`);
      for (const [value, title] of Object.entries(statuses)) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = title;
        select.append(option);
      }
      select.value = entry.status;
      select.addEventListener('change', async () => {
        select.disabled = true;
        const { data, error } = await db.from('program_subject_progress')
          .update({ status: select.value }).eq('id', entry.id).eq('user_id', user.id)
          .select('id,status').single();
        if (error || !data?.id) {
          select.value = entry.status;
          report('No se pudo actualizar la asignatura. Inténtalo de nuevo.');
        } else {
          entry.status = data.status;
          report('Estado actualizado.');
          render();
        }
        select.disabled = false;
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Quitar';
      remove.setAttribute('aria-label', `Quitar ${entry.subject_name}`);
      remove.addEventListener('click', async () => {
        remove.disabled = true;
        const { data, error } = await db.from('program_subject_progress')
          .delete().eq('id', entry.id).eq('user_id', user.id).select('id').single();
        if (error || !data?.id) {
          report('No se pudo quitar la asignatura. Inténtalo de nuevo.');
          remove.disabled = false;
        } else {
          entries = entries.filter(item => item.id !== data.id);
          report('Asignatura retirada.');
          render();
        }
      });
      row.append(label, select, remove);
      list.append(row);
    }
  }

  async function loadEntries() {
    const expected = chosen;
    const { data, error } = await db.from('program_subject_progress')
      .select('id,program_slug,subject_name,semester,status').eq('user_id', user.id)
      .eq('program_slug', expected).order('semester').order('subject_name');
    if (expected !== chosen) return;
    if (error) {
      report('No se pudieron cargar tus asignaturas de este programa.');
      return;
    }
    entries = data || [];
    render();
  }

  async function initialize(event) {
    user = event.detail.user;
    const [catalogResponse, profileResponse] = await Promise.all([
      fetch('/assets/study-programs.json').then(response => response.ok ? response.json() : null).catch(() => null),
      db.from('profiles').select('program_slug').eq('id', user.id).single()
    ]);
    if (!Array.isArray(catalogResponse) || profileResponse.error) return;
    programs = catalogResponse.filter(item => /^programa-[a-z0-9-]+$/.test(item.slug) &&
      typeof item.title === 'string' && /^\/lectura-[a-z0-9-]+\.html$/.test(item.path));
    for (const program of programs) {
      if (program.slug === 'programa-odontologia') continue;
      const option = document.createElement('option');
      option.value = program.slug;
      option.textContent = program.title;
      selection.append(option);
    }
    chosen = programs.some(program => program.slug === profileResponse.data?.program_slug)
      ? profileResponse.data.program_slug : 'programa-odontologia';
    selection.value = chosen;
    section.hidden = false;
    showProgram();
  }

  saveButton.addEventListener('click', async () => {
    if (!user || !programs.some(program => program.slug === selection.value)) return;
    saveButton.disabled = true;
    const selected = selection.value;
    const { data, error } = await db.from('profiles').update({ program_slug: selected })
      .eq('id', user.id).select('program_slug').single();
    if (error || data?.program_slug !== selected) {
      message.textContent = 'No se pudo guardar el programa. Comprueba tu conexión e inténtalo de nuevo.';
      selection.value = chosen;
    } else {
      chosen = selected;
      message.textContent = 'Programa guardado.';
      showProgram();
    }
    saveButton.disabled = false;
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!user || chosen === 'programa-odontologia') return;
    const subject = byId('otherSubjectName').value.trim();
    const semester = byId('otherSubjectSemester').valueAsNumber;
    const status = byId('otherSubjectStatus').value;
    if (subject.length < 2 || subject.length > 120 || !Number.isInteger(semester) ||
        semester < 1 || semester > 12 || !Object.hasOwn(statuses, status)) {
      report('Revisa el nombre, el semestre y el estado.');
      return;
    }
    const button = form.querySelector('button[type=submit]');
    button.disabled = true;
    const programAtSubmission = chosen;
    const { data, error } = await db.from('program_subject_progress').insert({
      user_id: user.id, program_slug: programAtSubmission, subject_name: subject, semester, status
    }).select('id,program_slug,subject_name,semester,status').single();
    if (error || !data?.id) {
      report(error?.code === '23505' ? 'Esta asignatura ya está registrada en ese semestre.' :
        'No se pudo registrar la asignatura. Inténtalo de nuevo.');
    } else {
      if (programAtSubmission === chosen) {
        entries.push(data);
        render();
      }
      form.reset();
      report('Asignatura registrada.');
    }
    button.disabled = false;
  });

  window.addEventListener('ou-profile-loaded', initialize);
  if (window.ouProfileState) void initialize({ detail: window.ouProfileState });
})();
