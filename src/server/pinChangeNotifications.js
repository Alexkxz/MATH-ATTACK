'use strict';

const fs = require('fs');
const path = require('path');

function createPinChangeNotifications(filePath) {
  let notifications = [];
  try {
    const saved = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!Array.isArray(saved)) throw new Error('El historial de cambios de PIN no es una lista.');
    notifications = saved.filter(item => item && typeof item.id === 'string' && typeof item.studentName === 'string');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  function persist(next) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const temporaryPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(temporaryPath, JSON.stringify(next, null, 2), 'utf8');
    try { fs.renameSync(temporaryPath, filePath); }
    catch (error) {
      try { fs.copyFileSync(temporaryPath, filePath); fs.unlinkSync(temporaryPath); }
      catch (copyError) { try { fs.unlinkSync(temporaryPath); } catch (_) {} throw copyError || error; }
    }
    notifications = next;
  }

  function list() {
    return notifications.map(item => ({ ...item }));
  }

  function record({ studentId, studentName, source }) {
    const event = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      studentId: String(studentId || ''),
      studentName: String(studentName || 'Alumno'),
      source: source === 'student' ? 'student' : 'teacher',
      createdAt: Date.now(),
      readAt: null,
    };
    persist([event, ...notifications].slice(0, 100));
    return { ...event };
  }

  function remove(id) {
    const next=notifications.filter(item=>item.id!==id);
    if(next.length===notifications.length)return false;
    persist(next);
    return true;
  }

  function markAllRead() {
    const now = Date.now();
    persist(notifications.map(item => item.readAt ? item : { ...item, readAt: now }));
    return list();
  }

  return { list, record, remove, markAllRead };
}

module.exports = { createPinChangeNotifications };
