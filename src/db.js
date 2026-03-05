import { supabase } from './supabase';

// ── Checklists ────────────────────────────────────────────────────────────────

export async function fetchAllChecklists() {
  const { data, error } = await supabase
    .from('checklists')
    .select('*, tasks(*)')
    .order('created_at', { ascending: true });
  if (error) throw error;

  // Normalise: sort tasks by order_index
  return data.map(cl => ({
    ...cl,
    tasks: (cl.tasks || []).sort((a, b) => a.order_index - b.order_index),
  }));
}

export async function insertChecklist({ id, title }) {
  const { error } = await supabase
    .from('checklists')
    .insert({ id, title });
  if (error) throw error;
}

export async function updateChecklistTitle(id, title) {
  const { error } = await supabase
    .from('checklists')
    .update({ title })
    .eq('id', id);
  if (error) throw error;
}

export async function deleteChecklistById(id) {
  const { error } = await supabase
    .from('checklists')
    .delete()
    .eq('id', id);
  if (error) throw error;
  // tasks are deleted automatically via ON DELETE CASCADE
}

// ── Tasks ─────────────────────────────────────────────────────────────────────

export async function insertTask({ id, checklist_id, text, section, order_index }) {
  const { error } = await supabase
    .from('tasks')
    .insert({ id, checklist_id, text, completed: false, section, order_index });
  if (error) throw error;
}

export async function insertManyTasks(tasks) {
  if (!tasks.length) return;
  const { error } = await supabase.from('tasks').insert(tasks);
  if (error) throw error;
}

export async function updateTaskCompleted(id, completed) {
  const { error } = await supabase
    .from('tasks')
    .update({ completed })
    .eq('id', id);
  if (error) throw error;
}

export async function updateTaskText(id, text) {
  const { error } = await supabase
    .from('tasks')
    .update({ text })
    .eq('id', id);
  if (error) throw error;
}

export async function updateTaskOrder(tasks) {
  // tasks = [{ id, order_index }, ...]
  const updates = tasks.map(({ id }, i) =>
    supabase.from('tasks').update({ order_index: i }).eq('id', id)
  );
  await Promise.all(updates);
}

export async function deleteTaskById(id) {
  const { error } = await supabase.from('tasks').delete().eq('id', id);
  if (error) throw error;
}

export async function deleteManyTasks(ids) {
  if (!ids.length) return;
  const { error } = await supabase.from('tasks').delete().in('id', ids);
  if (error) throw error;
}
