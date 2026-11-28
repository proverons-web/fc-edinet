"use client";

import { useActionState, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import NewsWorkflowPanel from "@/app/components/NewsWorkflowPanel";
import NewsFramePreviews from "@/app/components/NewsFramePreviews";
import NewsLinkEditor from "@/app/components/NewsLinkEditor";
import {
  saveNews,
  type NewsFormState,
} from "@/app/admin/news/actions";
import type { NewsArticle, NewsCategory, UserRole } from "@/lib/types";

const initialState: NewsFormState = {};

export default function NewsEditorForm({
  article,
  categories,
  role,
}: {
  article?: NewsArticle | null;
  categories: NewsCategory[];
  role: UserRole;
}) {
  const [state, action, pending] = useActionState(saveNews, initialState);
  const [title, setTitle] = useState(article?.title ?? "");
  const [slug, setSlug] = useState(article?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(article?.slug));
  const [excerpt, setExcerpt] = useState(article?.excerpt ?? "");
  const [content, setContent] = useState(article?.content ?? "");
  const [titleRo, setTitleRo] = useState(article?.title_ro ?? "");
  const [excerptRo, setExcerptRo] = useState(article?.excerpt_ro ?? "");
  const [contentRo, setContentRo] = useState(article?.content_ro ?? "");
  const [roLocked, setRoLocked] = useState(article?.ro_translation_locked ?? false);
  const [categoryId, setCategoryId] = useState(article?.category_id ? String(article.category_id) : "");
  const [clearCover, setClearCover] = useState(false);
  const [selectedFile, setSelectedFile] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState(article?.cover_image_url ?? "");
  const [coverX, setCoverX] = useState(article?.cover_position_x ?? 50);
  const [coverY, setCoverY] = useState(article?.cover_position_y ?? 50);
  const [coverZoom, setCoverZoom] = useState(article?.cover_zoom ?? 100);
  const objectUrlRef = useRef<string | null>(null);

  const editor = role === "editor" || role === "admin";
  const visibleCover = clearCover && !selectedFile ? "" : preview;
  const categoryName = categories.find((item) => String(item.id) === categoryId)?.name ?? "";
  const readyForReview = title.trim().length >= 5 && title.trim().length <= 180
    && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
    && slug.length >= 3 && slug.length <= 180
    && Boolean(categoryId) && content.trim().length >= 20;

  useEffect(() => {
    if (!dirty) return;
    const warnOnLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnOnLeave);
    return () => window.removeEventListener("beforeunload", warnOnLeave);
  }, [dirty]);

  useEffect(() => () => {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
  }, []);

  useEffect(() => {
    if (state.error) setDirty(true);
  }, [state]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const intent = submitter?.value;
    if (intent === "publish" || (article?.status === "published" && intent === "save")) {
      const missing: string[] = [];
      if (!visibleCover) missing.push("нет обложки");
      if (!titleRo.trim() || !contentRo.trim()) missing.push("неполный ручной RO-перевод");
      const notice = intent === "publish"
        ? "Материал будет доступен всем посетителям."
        : "Сохранение сразу изменит опубликованную новость.";
      const message = `${notice}${missing.length ? `\n\nПредупреждения: ${missing.join(", ")}.` : ""}\n\nПродолжить?`;
      if (!window.confirm(message)) {
        event.preventDefault();
        return;
      }
    }
    setDirty(false);
  }
  const isAuthorLocked =
    role === "author" && Boolean(article) && article?.status !== "draft";

  const statusLabel = useMemo(() => {
    if (!article) return "Новая публикация";
    if (article.status === "draft") return "Черновик";
    if (article.status === "review") return "На проверке";
    return "Опубликовано";
  }, [article]);

  function handleTitle(value: string) {
    setTitle(value);
    if (!slugTouched) {
      setSlug(slugify(value));
    }
  }

  function handleFile(file?: File) {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }

    if (!file) {
      setSelectedFile(false);
      setPreview(article?.cover_image_url ?? "");
      return;
    }

    setSelectedFile(true);
    setCoverX(50); setCoverY(50); setCoverZoom(100);
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setPreview(url);
  }

  if (isAuthorLocked) {
    return (
      <div className="editorLocked">
        <p className="eyebrow blue">{statusLabel.toUpperCase()}</p>
        <h2>Материал передан редактору</h2>
        <p>
          Пока новость имеет статус «На проверке» или «Опубликовано»,
          автор не может менять её. Если редактор вернёт материал в
          черновики, редактирование снова станет доступно.
        </p>

        {article?.editor_note && (
          <div className="editorNoteBox">
            <strong>Комментарий редактора</strong>
            <p>{article.editor_note}</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <form action={action} className="newsEditorForm" onChange={() => setDirty(true)} onSubmit={handleSubmit}>
      {article && (
        <>
          <input type="hidden" name="article_id" value={String(article.id)} />
          <input type="hidden" name="article_updated_at" value={article.updated_at ?? ""} />
        </>
      )}

      <div className="editorTopline">
        <div>
          <span className={`statusPill status-${article?.status ?? "new"}`}>
            {statusLabel}
          </span>
          {article?.author_name && (
            <small>Автор: {article.author_name}</small>
          )}
        </div>
        <div className="newsWorkflowEditStatus">
          <small>{dirty ? "Есть несохранённые изменения" : "Изменений пока нет"}</small>
          {article?.updated_at && <small>Обновлено: {new Date(article.updated_at).toLocaleString("ru-RU")}</small>}
        </div>
      </div>

      <NewsWorkflowPanel
        title={title}
        slug={slug}
        excerpt={excerpt}
        content={content}
        titleRo={titleRo}
        excerptRo={excerptRo}
        contentRo={contentRo}
        roLocked={roLocked}
        categoryId={categoryId}
        categoryName={categoryName}
        coverUrl={visibleCover}
        coverX={coverX}
        coverY={coverY}
        coverZoom={coverZoom}
      />

      <div className="editorGrid">
        <section className="editorMain">
          <div className="fieldGroup">
            <label htmlFor="title">Заголовок</label>
            <input
              id="title"
              name="title"
              value={title}
              onChange={(event) => handleTitle(event.target.value)}
              maxLength={180}
              placeholder="Например: FC Edineț одержал победу..."
              required
            />
          </div>

          <div className="fieldGroup">
            <label htmlFor="slug">Slug / адрес новости</label>
            <input
              id="slug"
              name="slug"
              value={slug}
              onChange={(event) => {
                setSlugTouched(true);
                setSlug(slugify(event.target.value));
              }}
              placeholder="fc-edinet-pobeda-v-domashnem-matche"
              required
            />
            <small className="fieldHint">
              Страница будет доступна по адресу /news/{slug || "slug"}
            </small>
          </div>

          <div className="fieldGroup">
            <label htmlFor="excerpt">Краткое описание</label>
            <textarea
              id="excerpt"
              name="excerpt"
              rows={3}
              maxLength={420}
              value={excerpt}
              onChange={(event) => setExcerpt(event.target.value)}
              placeholder="Короткий анонс для карточки новости."
            />
          </div>

          <div className="fieldGroup">
            <label htmlFor="content">Полный текст</label>
            <NewsLinkEditor
              id="content"
              name="content"
              rows={18}
              value={content}
              onChange={(value)=>{setContent(value);setDirty(true);}}
              placeholder={"Первый абзац.\n\nВторой абзац.\n\nТретий абзац."}
              required
            />
            <small className="fieldHint">
              Оставляй пустую строку между абзацами.
            </small>
          </div>

          <fieldset className="i18nFieldset">
            <legend>Română / RO</legend>
            <div className="fieldGroup">
              <label htmlFor="title_ro">Titlu</label>
              <input id="title_ro" name="title_ro" value={titleRo} onChange={(event) => setTitleRo(event.target.value)} maxLength={180} placeholder="Titlul știrii în limba română" />
            </div>
            <div className="fieldGroup">
              <label htmlFor="excerpt_ro">Descriere scurtă</label>
              <textarea id="excerpt_ro" name="excerpt_ro" rows={3} maxLength={420} value={excerptRo} onChange={(event) => setExcerptRo(event.target.value)} />
            </div>
            <div className="fieldGroup">
              <label htmlFor="content_ro">Text complet</label>
              <NewsLinkEditor id="content_ro" name="content_ro" rows={14} value={contentRo} onChange={(value)=>{setContentRo(value);setDirty(true);}} onLinkChange={()=>setRoLocked(true)} />
              <label className="checkRow compact autoTranslationLock">
                <input
                  type="checkbox"
                  name="ro_translation_locked"
                  checked={roLocked}
                  onChange={(event) => setRoLocked(event.target.checked)}
                />
                <span>
                  <strong>Зафиксировать ручной RO</strong>
                  <small>Если выключено, при изменении русского текста RO будет обновляться автоматически.</small>
                </span>
              </label>
              <small className="i18nHint">Автоперевод выполняется на сервере. Если сервис недоступен, сайт использует существующий RO или русский fallback.</small>
            </div>
          </fieldset>

          {article?.editor_note && !editor && (
            <div className="editorNoteBox">
              <strong>Комментарий редактора</strong>
              <p>{article.editor_note}</p>
            </div>
          )}

          {editor && (
            <div className="fieldGroup">
              <label htmlFor="editor_note">Комментарий редактора</label>
              <textarea
                id="editor_note"
                name="editor_note"
                rows={4}
                defaultValue={article?.editor_note ?? ""}
                placeholder="Например: уточнить фамилию игрока или добавить фото."
              />
            </div>
          )}
        </section>

        <aside className="editorSidebar">
          <div className="editorSideCard">
            <h3>Параметры</h3>

            <div className="fieldGroup">
              <label htmlFor="category_id">Категория</label>
              <select
                id="category_id"
                name="category_id"
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                required
              >
                <option value="" disabled>
                  Выбери категорию
                </option>
                {categories.map((category) => (
                  <option key={category.id} value={String(category.id)}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            {editor && (
              <label className="checkRow">
                <input
                  type="checkbox"
                  name="is_featured"
                  defaultChecked={article?.is_featured ?? false}
                />
                <span>
                  <strong>Главная новость</strong>
                  <small>
                    Получит приоритет на главной странице.
                  </small>
                </span>
              </label>
            )}
          </div>

          <div className="editorSideCard">
            <h3>Обложка</h3>

            <div className="coverPreview newsCoverEditorPreview">
              {visibleCover ? (
                <img className="newsCoverManaged" src={visibleCover} alt="" style={{objectPosition:`${coverX}% ${coverY}%`,transform:`scale(${coverZoom/100})`,transformOrigin:`${coverX}% ${coverY}%`}} />
              ) : (
                <span>ОБЛОЖКА НОВОСТИ</span>
              )}
            </div>
            <div className="newsCoverControls">
              <label><span>Фокус X <b>{coverX}%</b></span><input name="cover_position_x" type="range" min="0" max="100" value={coverX} onChange={(e)=>setCoverX(Number(e.target.value))}/></label>
              <label><span>Фокус Y <b>{coverY}%</b></span><input name="cover_position_y" type="range" min="0" max="100" value={coverY} onChange={(e)=>setCoverY(Number(e.target.value))}/></label>
              <label><span>Zoom <b>{coverZoom}%</b></span><input name="cover_zoom" type="range" min="100" max="200" value={coverZoom} onChange={(e)=>setCoverZoom(Number(e.target.value))}/></label>
              <small>Проверь реальные области обрезки ниже.</small>
            </div>
            <NewsFramePreviews src={visibleCover} x={coverX} y={coverY} zoom={coverZoom}/>

            <div className="fieldGroup">
              <label htmlFor="cover_file">Новое изображение</label>
              <input
                id="cover_file"
                name="cover_file"
                data-news-cover="true"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) =>
                  handleFile(event.target.files?.[0])
                }
              />
              <small className="fieldHint">
                JPG, PNG или WEBP. До 8 МБ.
              </small>
            </div>

            {article?.cover_image_url && (
              <label className="checkRow compact">
                <input type="checkbox" name="clear_cover" checked={clearCover} onChange={(event) => setClearCover(event.target.checked)} />
                <span>Удалить обложку из новости</span>
              </label>
            )}
          </div>

          <div className="editorSideCard editorialActions">
            <h3>Действия</h3>

            {state.error && (
              <div className="formError">{state.error}</div>
            )}

            <button
              className="editorButton secondary"
              name="intent"
              value="save"
              type="submit"
              disabled={pending}
            >
              {pending ? "Сохраняем..." : "Сохранить"}
            </button>

            {(role === "author" || editor) && (
              <button
                className="editorButton review"
                name="intent"
                value="submit_review"
                type="submit"
                disabled={pending || !readyForReview}
                title={!readyForReview ? "Сначала заполни обязательные поля" : undefined}
              >
                Отправить на проверку
              </button>
            )}

            {editor && (
              <>
                <button
                  className="editorButton publish"
                  name="intent"
                  value="publish"
                  type="submit"
                  disabled={pending || !readyForReview}
                  title={!readyForReview ? "Сначала заполни обязательные поля" : undefined}
                >
                  Опубликовать
                </button>

                {article && article.status !== "draft" && (
                  <button
                    className="editorButton return"
                    name="intent"
                    value="return_draft"
                    type="submit"
                    disabled={pending}
                  >
                    Вернуть в черновики
                  </button>
                )}
              </>
            )}
          </div>
        </aside>
      </div>
    </form>
  );
}

function slugify(value: string) {
  const map: Record<string, string> = {
    а:"a",б:"b",в:"v",г:"g",д:"d",е:"e",ё:"e",ж:"zh",з:"z",
    и:"i",й:"y",к:"k",л:"l",м:"m",н:"n",о:"o",п:"p",р:"r",
    с:"s",т:"t",у:"u",ф:"f",х:"h",ц:"ts",ч:"ch",ш:"sh",
    щ:"sch",ъ:"",ы:"y",ь:"",э:"e",ю:"yu",я:"ya",
  };

  return value
    .toLowerCase()
    .split("")
    .map((char) => map[char] ?? char)
    .join("")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}
