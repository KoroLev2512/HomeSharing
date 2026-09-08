"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { useSession, signOut } from "next-auth/react";
import Link from "next/link";
import Image from "next/image";
import { Input } from "@/widgets/Input";
import Loader from "@/shared/ui/Loader/Loader";
import { MeService } from "@/shared/lib/meService";
import { BinIcon } from "@/shared/icons";
import styles from "./styles.module.scss";

type LegalMode = "ip" | "ooo";

export default function SettingsPage(): React.JSX.Element | null {
  const { data: session, status, update: updateSession } = useSession();

  const [isSaved, setIsSaved] = useState(false);
  const [legalMode, setLegalMode] = useState<LegalMode>("ip");

  const [profileLoading, setProfileLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  const [isHost, setIsHost] = useState<boolean>(Boolean(session?.user?.isHost));
  const [activeRole, setActiveRole] = useState<'guest' | 'host'>(
    (session?.user?.activeRole as 'guest' | 'host') || (session?.user?.isHost ? 'host' : 'guest')
  );
  const [isRoleSwitching, setIsRoleSwitching] = useState<boolean>(false);
  const [roleMessage, setRoleMessage] = useState<string | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);

  const [passportDoc, setPassportDoc] = useState<{ url: string | null; name: string | null }>({
    url: null,
    name: null,
  });
  const [passportUploading, setPassportUploading] = useState(false);
  const [passportError, setPassportError] = useState<string | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const [hostUpdating, setHostUpdating] = useState<boolean>(false);
  const [hostError, setHostError] = useState<string | null>(null);
  const [hostMessage, setHostMessage] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState<boolean>(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const avatarFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setIsHost(Boolean(session?.user?.isHost));
    if (session?.user?.activeRole) {
      setActiveRole(session.user.activeRole as 'guest' | 'host');
    }
  }, [session?.user?.isHost, session?.user?.activeRole]);

  const handleSwitchActiveRole = async (targetRole: 'guest' | 'host') => {
    if (isRoleSwitching || activeRole === targetRole) return;
    setIsRoleSwitching(true);
    setRoleError(null);
    setRoleMessage(null);
    try {
      await MeService.switchActiveRole(targetRole);
      setActiveRole(targetRole);
      if (targetRole === 'host') {
        setIsHost(true);
      }
      setRoleMessage(
        targetRole === 'host'
          ? 'Активная роль изменена на «Владелец». Главная страница и навигация переключены на центр управления жильём.'
          : 'Активная роль изменена на «Гость». Главная страница и навигация переключены на сценарий гостя.'
      );
      await updateSession?.({
        user: {
          ...session?.user,
          activeRole: targetRole,
          isHost: targetRole === 'host' ? true : session?.user?.isHost,
        },
      });
    } catch (err) {
      setRoleError(err instanceof Error ? err.message : 'Не удалось переключить роль');
    } finally {
      setIsRoleSwitching(false);
    }
  };

  useEffect(() => {
    if (!avatarModalOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAvatarModalOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [avatarModalOpen]);

  const handleToggleHost = async () => {
    if (hostUpdating) return;
    const next = !isHost;
    setHostUpdating(true);
    setHostError(null);
    setHostMessage(null);
    try {
      await MeService.setHost(next);
      setIsHost(next);
      setHostMessage(
        next
          ? "Роль арендодателя активирована. Перейдите в кабинет, чтобы добавить первое объявление."
          : "Роль арендодателя отключена.",
      );
      await updateSession?.();
    } catch (err) {
      setHostError(err instanceof Error ? err.message : "Не удалось обновить роль");
    } finally {
      setHostUpdating(false);
    }
  };

  const defaultAvatar = "/users/user_1.webp";
  const initialEmail = session?.user?.email ?? "";
  const initialName = session?.user?.name ?? "";

  const [avatarUrl, setAvatarUrl] = useState<string>(
    (typeof session?.user?.image === "string" && session.user.image) ? session.user.image : defaultAvatar,
  );

  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    middleName: "",
    passport: "",
    phone: "",
    email: initialEmail,
    innIp: "",
    kppOoo: "",
    innOoo: "",
  });

  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const loadProfileData = useCallback(async () => {
    setProfileLoading(true);
    setLoadError(null);
    try {
      const data = await MeService.getProfile();
      if (data) {
        setForm((prev) => ({
          ...prev,
          firstName: data.firstName || prev.firstName,
          lastName: data.lastName || prev.lastName,
          middleName: data.middleName || prev.middleName,
          phone: data.phone || prev.phone,
          passport: data.passport || prev.passport,
          innIp: data.innIp || prev.innIp,
          kppOoo: data.kppOoo || prev.kppOoo,
          innOoo: data.innOoo || prev.innOoo,
          email: data.email || prev.email,
        }));
        setPassportDoc({
          url: data.passportFileUrl || null,
          name: data.passportFileName || null,
        });
        if (data.legalMode) setLegalMode(data.legalMode);
        if (data.activeRole) setActiveRole(data.activeRole);
        setIsHost(Boolean(data.isHost));
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Не удалось загрузить данные профиля');
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfileData();
  }, [loadProfileData]);

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      email: session?.user?.email ?? prev.email,
      firstName: prev.firstName || initialName,
    }));

    setAvatarUrl(
      (typeof session?.user?.image === "string" && session.user.image) ? session.user.image : defaultAvatar,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user?.email, session?.user?.image, initialName]);

  const onChange = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setIsSaved(false);
    setProfileError(null);
    setValidationErrors((prev) => ({ ...prev, [key]: '' }));
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
  };

  const handlePassportFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPassportUploading(true);
    setPassportError(null);
    try {
      const res = await MeService.uploadPassportDocument(file);
      setPassportDoc({
        url: res.passportFileUrl,
        name: res.passportFileName,
      });
      setIsSaved(true);
    } catch (err) {
      setPassportError(err instanceof Error ? err.message : 'Ошибка при загрузке документа');
    } finally {
      setPassportUploading(false);
    }
  };

  const handleRemovePassportDoc = async () => {
    setPassportUploading(true);
    setPassportError(null);
    try {
      await MeService.removePassportDocument();
      setPassportDoc({ url: null, name: null });
    } catch (err) {
      setPassportError(err instanceof Error ? err.message : 'Ошибка при удалении документа');
    } finally {
      setPassportUploading(false);
    }
  };

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await signOut({ callbackUrl: '/login' });
    } catch {
      window.location.href = '/login';
    } finally {
      setIsSigningOut(false);
    }
  };

  const handleSave = async () => {
    // Валидация обязательных полей (UC-02)
    const errors: Record<string, string> = {};
    if (!form.firstName.trim()) {
      errors.firstName = 'Имя обязательно для заполнения';
    }
    if (!form.lastName.trim()) {
      errors.lastName = 'Фамилия обязательна для заполнения';
    }

    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      setProfileError('Пожалуйста, заполните обязательные поля');
      return;
    }

    setValidationErrors({});
    setProfileSaving(true);
    setProfileError(null);
    setIsSaved(false);
    try {
      const updated = await MeService.updateProfile({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        middleName: form.middleName.trim(),
        phone: form.phone.trim(),
        passport: form.passport.trim(),
        innIp: form.innIp.trim(),
        kppOoo: form.kppOoo.trim(),
        innOoo: form.innOoo.trim(),
        legalMode,
      });
      setIsSaved(true);
      if (updated?.name) {
        await updateSession?.({ user: { ...session?.user, name: updated.name } });
      }
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Не удалось сохранить профиль');
    } finally {
      setProfileSaving(false);
    }
  };

  const hasCustomAvatar = Boolean(
    typeof session?.user?.image === "string" && session.user.image.trim().length > 0,
  );

  const uploadFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setAvatarError("Можно загружать только изображения");
      return;
    }
    setAvatarModalOpen(false);
    setAvatarUploading(true);
    setAvatarError(null);
    setIsSaved(false);
    try {
      const image = await MeService.uploadAvatar(file);
      setAvatarUrl(image || defaultAvatar);
      await updateSession?.({ user: { ...session?.user, image } });
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : "Не удалось загрузить фото");
    } finally {
      setAvatarUploading(false);
      if (avatarFileInputRef.current) avatarFileInputRef.current.value = "";
    }
  };

  const handleDeleteAvatar = () => {
    if (avatarUploading || !hasCustomAvatar) return;
    setAvatarModalOpen(false);
    setAvatarUploading(true);
    setAvatarError(null);
    setIsSaved(false);
    void MeService.resetAvatar()
      .then(async () => {
        setAvatarUrl(defaultAvatar);
        await updateSession?.({ user: { ...session?.user, image: null } });
      })
      .catch((err) => {
        setAvatarError(err instanceof Error ? err.message : "Не удалось удалить фото");
      })
      .finally(() => {
        setAvatarUploading(false);
      });
  };

  const handleAvatarFile: React.ChangeEventHandler<HTMLInputElement> = (e) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    void uploadFile(file);
  };

  const [pwForm, setPwForm] = useState({ current: "", next: "", repeat: "" });
  const [pwStatus, setPwStatus] = useState<{ error: string; success: boolean; loading: boolean }>({
    error: "",
    success: false,
    loading: false,
  });

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwStatus({ error: "", success: false, loading: true });
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: pwForm.current,
          newPassword: pwForm.next,
          newPasswordRepeat: pwForm.repeat,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwStatus({ error: data.error ?? "Ошибка сервера", success: false, loading: false });
      } else {
        setPwForm({ current: "", next: "", repeat: "" });
        setPwStatus({ error: "", success: true, loading: false });
      }
    } catch {
      setPwStatus({ error: "Не удалось отправить запрос", success: false, loading: false });
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    void uploadFile(file);
  };

  if (status === "loading" || (profileLoading && !form.firstName && !loadError)) {
    return <Loader />;
  }

  if (status === "unauthenticated" || !session?.user) {
    return null;
  }

  if (loadError && !form.firstName) {
    return (
      <div className={styles.page}>
        <div className={styles.header}>
          <h1 className={styles.title}>Профиль пользователя</h1>
        </div>
        <div className={styles.errorStateCard}>
          <div className={styles.errorStateTitle}>⚠️ Ошибка загрузки профиля</div>
          <p className={styles.errorStateText}>
            {loadError}. Не удалось получить данные вашего профиля с сервера.
          </p>
          <button type="button" className={styles.retryBtn} onClick={loadProfileData}>
            🔄 Повторить попытку
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Профиль и параметры</h1>
      </div>

      <div className={styles.content}>
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Персональные данные</h2>

          <div className={styles.profilePhotoBlock}>
            <div
              className={styles.avatarEditor}
              data-modal-open={avatarModalOpen ? "" : undefined}
            >
              <div className={styles.avatarFrame}>
                {hasCustomAvatar && (
                  <button
                    type="button"
                    className={styles.avatarDeleteBtn}
                    onClick={handleDeleteAvatar}
                    aria-label="Удалить фото профиля"
                    disabled={avatarUploading}
                  >
                    <BinIcon />
                  </button>
                )}
                <input
                  ref={avatarFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/avif"
                  onChange={handleAvatarFile}
                  className={styles.hiddenFileInput}
                  disabled={avatarUploading}
                  aria-hidden
                />
                <button
                  type="button"
                  className={styles.avatarTrigger}
                  aria-label="Фото профиля"
                  aria-haspopup="dialog"
                  disabled={avatarUploading}
                  onClick={() => {
                    if (avatarUploading) return;
                    setAvatarModalOpen(true);
                  }}
                >
                  <span className={styles.avatarRing}>
                    <Image src={avatarUrl} alt="" width={104} height={104} />
                    {avatarUploading && (
                      <span className={styles.avatarUploadOverlay} aria-live="polite">
                        <span className={styles.avatarUploadSpinner} />
                      </span>
                    )}
                    {!avatarUploading && (
                      <span className={styles.avatarHoverOverlay}>
                        <span className={styles.avatarHoverText}>Загрузить</span>
                      </span>
                    )}
                  </span>
                </button>
              </div>
            </div>
            {avatarError && <div className={styles.hostError}>{avatarError}</div>}
          </div>

          <div className={styles.grid2}>
            <div className={styles.field}>
              <Input
                label="Имя"
                type="text"
                value={form.firstName}
                onChange={onChange("firstName")}
                placeholder="Иван"
                size="medium"
                state={validationErrors.firstName ? "error" : "enabled"}
              />
              {validationErrors.firstName && (
                <span className={styles.fieldError}>{validationErrors.firstName}</span>
              )}
            </div>
            <div className={styles.field}>
              <Input
                label="Фамилия"
                type="text"
                value={form.lastName}
                onChange={onChange("lastName")}
                placeholder="Иванов"
                size="medium"
                state={validationErrors.lastName ? "error" : "enabled"}
              />
              {validationErrors.lastName && (
                <span className={styles.fieldError}>{validationErrors.lastName}</span>
              )}
            </div>
          </div>

          <div className={styles.grid2}>
            <div className={styles.field}>
              <Input
                label="Отчество"
                type="text"
                value={form.middleName}
                onChange={onChange("middleName")}
                placeholder="Иванович"
                size="medium"
                state="enabled"
              />
            </div>
            <div className={styles.field}>
              <Input
                label="Серия и номер паспорта"
                type="text"
                value={form.passport}
                onChange={onChange("passport")}
                placeholder="4512 897605"
                size="medium"
                state="enabled"
              />
            </div>
          </div>

          <div className={styles.grid2}>
            <div className={styles.field}>
              <Input
                label="Телефон"
                type="tel"
                value={form.phone}
                onChange={onChange("phone")}
                placeholder="+7 (999) 000-00-00"
                size="medium"
                state="enabled"
              />
            </div>
            <div className={styles.field}>
              <div className={styles.fieldLabelRow}>
                <label className={styles.fieldLabel}>Email</label>
                <span className={styles.readOnlyBadge}>Только чтение</span>
              </div>
              <input
                type="email"
                value={form.email}
                disabled
                readOnly
                className={styles.input}
                style={{ cursor: "not-allowed", background: "#f1f5f9", color: "#64748b" }}
                title="Email не подлежит изменению после регистрации"
              />
              <span className={styles.fieldHint}>🔒 Email привязан к вашей учетной записи и не подлежит изменению.</span>
            </div>
          </div>

          {/* Документы пользователя (Паспорт РФ) — UC-01, UC-02 */}
          <div className={styles.documentCard}>
            <div className={styles.documentTop}>
              <div className={styles.documentIcon}>📑</div>
              <div className={styles.documentInfo}>
                <div className={styles.documentTitle}>Паспорт (документ, удостоверяющий личность)</div>
                <div className={styles.documentSubtitle}>
                  {passportDoc.url ? (
                    <>Прикрепленный файл: <strong>{passportDoc.name || 'Скан_паспорта.pdf'}</strong></>
                  ) : (
                    'Файл скана паспорта ещё не прикреплен. Загрузите документ для верификации и заключения договоров.'
                  )}
                </div>
              </div>
              <div className={`${styles.documentBadge} ${passportDoc.url ? styles.documentBadgeActive : ''}`}>
                {passportDoc.url ? '✓ Загружен' : 'Не прикреплен'}
              </div>
            </div>

            <div className={styles.documentActions}>
              {passportDoc.url && (
                <a
                  href={passportDoc.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={passportDoc.name || 'passport'}
                  className={styles.documentDownloadBtn}
                  title="Выгрузить или просмотреть документ"
                >
                  📥 Выгрузить / Просмотреть
                </a>
              )}
              <label className={styles.documentUploadBtn}>
                {passportUploading ? 'Загрузка...' : (passportDoc.url ? '🔄 Заменить скан' : '➕ Загрузить файл паспорта')}
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={handlePassportFileUpload}
                  disabled={passportUploading}
                  style={{ display: 'none' }}
                />
              </label>
              {passportDoc.url && (
                <button
                  type="button"
                  onClick={handleRemovePassportDoc}
                  disabled={passportUploading}
                  className={styles.documentRemoveBtn}
                  title="Удалить прикрепленный документ"
                >
                  Удалить файл
                </button>
              )}
            </div>
            {passportError && <div className={styles.hostError} style={{ marginTop: '0.75rem' }}>{passportError}</div>}
          </div>
        </section>

        {isHost && (
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Данные юридического лица</h2>
            <div className={styles.divider} />

            <div className={styles.legalTop}>
              <label className={styles.radioRow}>
                <input
                  type="radio"
                  name="legalMode"
                  checked={legalMode === "ip"}
                  onChange={() => {
                    setIsSaved(false);
                    setLegalMode("ip");
                  }}
                />
                <span>Работать как ИП</span>
              </label>

              <label className={styles.radioRow}>
                <input
                  type="radio"
                  name="legalMode"
                  checked={legalMode === "ooo"}
                  onChange={() => {
                    setIsSaved(false);
                    setLegalMode("ooo");
                  }}
                />
                <span>Работать как ООО</span>
              </label>
            </div>

            <div className={styles.legalGrid}>
              <div className={styles.legalCol}>
                <div className={styles.field}>
                  <Input
                    label="ИНН"
                    type="text"
                    value={form.innIp}
                    onChange={onChange("innIp")}
                    placeholder="10567557845"
                    size="medium"
                    state="enabled"
                  />
                </div>
              </div>

              <div className={styles.legalCol}>
                <div className={legalMode === "ip" ? styles.disabledGroup : undefined}>
                  <div className={styles.field}>
                    <Input
                      label="КПП"
                      type="text"
                      value={form.kppOoo}
                      onChange={onChange("kppOoo")}
                      placeholder="1056755784"
                      size="medium"
                      state={legalMode === "ip" ? "disabled" : "enabled"}
                      disabled={legalMode === "ip"}
                    />
                  </div>
                  <div className={styles.field}>
                    <Input
                      label="ИНН"
                      type="text"
                      value={form.innOoo}
                      onChange={onChange("innOoo")}
                      placeholder="10567557845"
                      size="medium"
                      state={legalMode === "ip" ? "disabled" : "enabled"}
                      disabled={legalMode === "ip"}
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Блок 5: ЕСИА верификация (§4.1 диплома) */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Верификация личности (ЕСИА)</h2>
          <div className={styles.hostBlock}>
            <div className={styles.hostInfo}>
              <div className={styles.hostTitle}>
                {session?.user?.esiaVerifiedAt
                  ? `✓ Личность подтверждена через ЕСИА`
                  : 'Личность не подтверждена'}
              </div>
              <p className={styles.hostText}>
                {session?.user?.esiaVerifiedAt
                  ? `Подтверждено ${new Date(session.user.esiaVerifiedAt as string).toLocaleDateString('ru-RU')} · Повышенный уровень доверия.`
                  : 'Подтвердите личность через Госуслуги (ЕСИА) для расширенного доступа и повышения доверия к профилю.'}
              </p>
            </div>
            <div className={styles.hostActions}>
              {!session?.user?.esiaVerifiedAt && (
                <a href="/login" className={styles.hostBtnPrimary} style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
                  Войти через ЕСИА
                </a>
              )}
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Активная роль и контекст работы</h2>
          <div className={styles.roleCard}>
            <div className={styles.roleHeader}>
              <div>
                <p style={{ margin: '0 0 0.5rem', color: '#64748b', fontSize: '0.875rem' }}>
                  Один аккаунт может одновременно выступать и как Гость, и как Владелец. Выберите активную роль:
                </p>
              </div>
              <div className={`${styles.roleStatusPill} ${activeRole === 'host' ? styles.roleStatusPillActiveHost : styles.roleStatusPillActiveGuest}`}>
                <span>●</span> {activeRole === 'host' ? 'Активен: Владелец' : 'Активен: Гость'}
              </div>
            </div>

            <div className={styles.roleSwitcherGrid} role="radiogroup" aria-label="Выбор активной роли">
              <button
                type="button"
                role="radio"
                aria-checked={activeRole === 'guest'}
                className={`${styles.roleOptionCard} ${activeRole === 'guest' ? styles.roleOptionCardSelected : ''}`}
                onClick={() => handleSwitchActiveRole('guest')}
                disabled={isRoleSwitching}
              >
                <div className={styles.roleOptionTop}>
                  <div className={styles.roleOptionTitle}>
                    <span>👤</span> Гость (Арендатор)
                  </div>
                  {activeRole === 'guest' && (
                    <span className={styles.roleActiveBadge}>Активна</span>
                  )}
                </div>
                <p className={styles.roleOptionDesc}>
                  Поиск жилья, каталог помещений, избранное, управление бронированиями, принятие приглашений и цифровой ключ.
                </p>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={activeRole === 'host'}
                className={`${styles.roleOptionCard} ${activeRole === 'host' ? styles.roleOptionCardSelected : ''}`}
                onClick={() => handleSwitchActiveRole('host')}
                disabled={isRoleSwitching}
              >
                <div className={styles.roleOptionTop}>
                  <div className={styles.roleOptionTitle}>
                    <span>🏠</span> Владелец помещения
                  </div>
                  {activeRole === 'host' && (
                    <span className={styles.roleActiveBadge}>Активна</span>
                  )}
                </div>
                <p className={styles.roleOptionDesc}>
                  Управление объектами недвижимости, статусы помещений, приглашения жильцов, договоры и заселения.
                </p>
              </button>
            </div>

            {roleError && <div className={styles.hostError}>{roleError}</div>}

            {roleMessage && (
              <div className={styles.roleNotificationSuccess}>
                <div>{roleMessage}</div>
                <div className={styles.roleQuickLinks}>
                  <Link href="/" className={styles.roleQuickLink}>
                    На Главную →
                  </Link>
                  {activeRole === 'host' && (
                    <Link href="/host/listings" className={styles.roleQuickLink}>
                      В мои помещения →
                    </Link>
                  )}
                  {activeRole === 'guest' && (
                    <Link href="/bookings" className={styles.roleQuickLink}>
                      В бронирования →
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Роль арендодателя</h2>
          <div className={styles.hostBlock}>
            <div className={styles.hostInfo}>
              <div className={styles.hostTitle}>
                {isHost ? "Вы — арендодатель" : "Стать арендодателем"}
              </div>
              <p className={styles.hostText}>
                {isHost
                  ? "Вы можете публиковать собственные объявления и принимать заявки на бронирование."
                  : "Активируйте роль арендодателя, чтобы размещать свои квартиры и получать заявки от гостей."}
              </p>
              {hostError && <div className={styles.hostError}>{hostError}</div>}
              {hostMessage && <div className={styles.hostMessage}>{hostMessage}</div>}
            </div>
            <div className={styles.hostActions}>
              <button
                type="button"
                onClick={handleToggleHost}
                disabled={hostUpdating}
                className={isHost ? styles.hostBtnSecondary : styles.hostBtnPrimary}
              >
                {hostUpdating
                  ? "Обновляем..."
                  : isHost
                  ? "Отключить роль"
                  : "Стать арендодателем"}
              </button>
              {isHost && (
                <Link href="/host/listings" className={styles.hostBtnLink}>
                  Перейти в кабинет
                </Link>
              )}
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Безопасность</h2>
          <div className={styles.pwBlock}>
            <form onSubmit={handleChangePassword} className={styles.pwForm}>
              <div className={styles.grid2}>
                <div className={styles.field}>
                  <Input
                    label="Текущий пароль"
                    type="password"
                    value={pwForm.current}
                    onChange={(e) => {
                      setPwStatus((s) => ({ ...s, error: "", success: false }));
                      setPwForm((f) => ({ ...f, current: e.target.value }));
                    }}
                    placeholder="••••••••"
                    size="medium"
                    showPasswordToggle
                    disabled={pwStatus.loading}
                    state={pwStatus.loading ? "disabled" : "enabled"}
                    autoComplete="current-password"
                  />
                </div>
                <div />
              </div>
              <div className={styles.grid2}>
                <div className={styles.field}>
                  <Input
                    label="Новый пароль"
                    type="password"
                    value={pwForm.next}
                    onChange={(e) => {
                      setPwStatus((s) => ({ ...s, error: "", success: false }));
                      setPwForm((f) => ({ ...f, next: e.target.value }));
                    }}
                    placeholder="••••••••"
                    size="medium"
                    showPasswordToggle
                    disabled={pwStatus.loading}
                    state={pwStatus.loading ? "disabled" : "enabled"}
                    autoComplete="new-password"
                  />
                </div>
                <div className={styles.field}>
                  <Input
                    label="Повторите новый пароль"
                    type="password"
                    value={pwForm.repeat}
                    onChange={(e) => {
                      setPwStatus((s) => ({ ...s, error: "", success: false }));
                      setPwForm((f) => ({ ...f, repeat: e.target.value }));
                    }}
                    placeholder="••••••••"
                    size="medium"
                    showPasswordToggle
                    disabled={pwStatus.loading}
                    state={pwStatus.loading ? "disabled" : "enabled"}
                    autoComplete="new-password"
                  />
                </div>
              </div>
              {pwStatus.error && <div className={styles.hostError}>{pwStatus.error}</div>}
              {pwStatus.success && <div className={styles.hostMessage}>Пароль успешно изменён</div>}
              <div className={styles.pwFooter}>
                <button
                  type="submit"
                  className={styles.saveBtn}
                  disabled={pwStatus.loading || !pwForm.current || !pwForm.next || !pwForm.repeat}
                >
                  {pwStatus.loading ? "Сохранение..." : "Изменить пароль"}
                </button>
              </div>
            </form>
          </div>
        </section>

        <div className={styles.footer}>
          <button
            type="button"
            className={styles.saveBtn}
            onClick={handleSave}
            disabled={profileSaving}
          >
            {profileSaving ? "Сохранение..." : "Сохранить данные профиля"}
          </button>
          {profileError && <div className={styles.hostError} style={{ marginTop: '0.5rem' }}>{profileError}</div>}
          {isSaved && <div className={styles.savedText}>Данные профиля успешно сохранены</div>}
          {!isSaved && !profileError && <div className={styles.savedTextPlaceholder} aria-hidden="true" />}
        </div>

        {/* UC-04: Выход из аккаунта с завершением сессии */}
        <section className={styles.signOutSection}>
          <div className={styles.signOutCard}>
            <div>
              <div className={styles.signOutTitle}>Завершение сеанса</div>
              <p className={styles.signOutText}>
                Выход из системы завершит текущую сессию и перенаправит вас на экран входа.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={isSigningOut}
              className={styles.signOutActionBtn}
            >
              {isSigningOut ? 'Выход из системы...' : 'Выйти из аккаунта'}
            </button>
          </div>
        </section>
      </div>

      {avatarModalOpen && (
        <div
          className={styles.avatarModal}
          role="dialog"
          aria-modal="true"
          aria-label="Загрузка фото профиля"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setAvatarModalOpen(false);
          }}
        >
          <div className={styles.avatarModalCard}>
            <button
              type="button"
              className={styles.avatarModalClose}
              onClick={() => setAvatarModalOpen(false)}
              aria-label="Закрыть"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>

            <h3 className={styles.avatarModalTitle}>Фото профиля</h3>

            <div
              className={`${styles.avatarDropzone} ${isDragging ? styles.avatarDropzoneDragging : ""}`}
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
            >
              <svg className={styles.avatarDropzoneIcon} width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden>
                <path d="M24 8C16.268 8 10 14.268 10 22C10 22.353 10.015 22.703 10.044 23.049C7.147 24.283 5 27.163 5 30.5C5 35.194 8.806 39 13.5 39H34.5C39.194 39 43 35.194 43 30.5C43 27.163 40.853 24.283 37.956 23.049C37.985 22.703 38 22.353 38 22C38 14.268 31.732 8 24 8Z" fill="#F0F0F0" stroke="#D0D0D0" strokeWidth="1.5"/>
                <path d="M24 18V30M18 24L24 18L30 24" stroke="#8C8C8C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              <p className={styles.avatarDropzoneText}>Перетащите или загрузите фото</p>
              <p className={styles.avatarDropzoneHint}>PNG / JPEG / WEBP / AVIF. До 50 МБ.</p>
              <button
                type="button"
                className={styles.avatarDropzoneBtn}
                onClick={() => avatarFileInputRef.current?.click()}
              >
                Выбрать фото
              </button>
            </div>

            {hasCustomAvatar && (
              <button
                type="button"
                className={styles.avatarModalDelete}
                onClick={handleDeleteAvatar}
              >
                Удалить текущее фото
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
