// Тренеры, заведённые до появления ролей, не имеют поля isAdmin — считаем
// администратором аккаунт trainer1, пока кто-то явно не переназначит роль.
export function isTrainerAdmin(trainer) {
  if (!trainer) return false
  if (trainer.isAdmin === true) return true
  if (trainer.isAdmin === undefined && trainer.login === 'trainer1') return true
  return false
}

export function ownedGroupIds(groups, trainerId) {
  return new Set(groups.filter((g) => g.ownerId === trainerId).map((g) => g.id))
}

export function visibleGroups(groups, currentTrainer) {
  if (isTrainerAdmin(currentTrainer)) return groups
  return groups.filter((g) => g.ownerId === currentTrainer?.id)
}

// Управлять группой (и выдавать по ней уведомления о завершении АП) может только её владелец или админ.
export function canManageGroup(group, currentTrainer) {
  if (!group || !currentTrainer) return false
  return isTrainerAdmin(currentTrainer) || group.ownerId === currentTrainer.id
}

// Группы, которыми тренер сейчас управляет — свои (или все, если админ) и ещё не отправленные в архив.
export function activeVisibleGroups(groups, currentTrainer) {
  return visibleGroups(groups, currentTrainer).filter((g) => !g.archived)
}

// Отдельный вход для сотрудника, который выдаёт доступ в базу знаний Qbox (не тренер):
// видит только раздел Qbox — очередь заявок от тренеров — и отмечает «Доступ выдан».
export function isQboxOperator(trainer) {
  return !!trainer && trainer.qboxOperator === true && !isTrainerAdmin(trainer)
}
