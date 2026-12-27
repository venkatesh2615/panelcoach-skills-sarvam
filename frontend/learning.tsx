import {StudyLink} from "./studio"
import {
  Sparkles,
  CirclePlay,
  BookOpen,
  ArrowUpRight,
  Search,
} from "lucide-react";

export function Preparing({ error = "" }) {
  return (
    <section className="preparing" role="status">
      <div className="spinner">
        <Sparkles size={32} />
      </div>
      <h2>Congratulations on taking time to practise!</h2>
      <p>
        {error ||
          "Your panel is reviewing the available answers against the rubric and preparing your personal learning roadmap."}
      </p>
      <small>Keep this tab open. Your PDF will download when it’s ready.</small>
      {error && (
        <p>
          <button onClick={() => location.reload()}>Check again</button>
        </p>
      )}
    </section>
  );
}
function ResourceCard({ link }) {
  const url = new URL(link.url);
  const video =
    url.hostname === "www.youtube.com" || url.hostname === "youtube.com";
  const id = video && url.searchParams.get("v");
  const search = link.source === "Search";
  const action = search
    ? video
      ? "Find videos"
      : "Find courses"
    : video
      ? "Watch video"
      : url.pathname.startsWith("/news/")
        ? "Open reading"
        : "Open course";
  const Icon = search ? Search : video ? CirclePlay : BookOpen;
  return (
    <a
      className={video ? "videoRef" : "courseRef"}
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
    >
      <span className="refArt">
        <Icon size={30} aria-hidden />
        {id && /^[\w-]{11}$/.test(id) && (
          <img
            alt=""
            referrerPolicy="no-referrer"
            src={"https://i.ytimg.com/vi/" + id + "/mqdefault.jpg"}
            onError={(e) => (e.currentTarget.hidden = true)}
          />
        )}
      </span>
      <span className="refText">
        <strong>
          <Icon size={17} />
          {action}
          <ArrowUpRight size={16} />
        </strong>
        <span>{link.title}</span>
        <small>{url.hostname.replace(/^www\./, "")}</small>
      </span>
    </a>
  );
}

function References({ r }) {
  const items = r.priorities?.filter((item) => item.resources?.length);
  if (!items?.length) return null;
  return (
    <div className="studyRefs">
      <h2>Learning references</h2>
      {items.map((item, i) => (
        <div key={i}>
          <h3>{item.skill}</h3>
          <div className="courseLinks">
            {item.resources.map((link, j) => (
              <ResourceCard key={j} link={link} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
export function Breakdown({ r }) {
  return (
    <div className="breakdown">
      <h4>Competency &amp; rubric breakdown</h4>
      <div className="row">
        <strong>{r.score == null ? "Unrated" : r.score + "/100"}</strong>
        <span className="badge">Practice readiness · {r.verdict}</span>
      </div>
      {r.coverage != null && (
        <p>
          {r.answered} of {r.quota} answers scored · {r.coverage}% of rubric
          weight assessed
        </p>
      )}
      {(r.secondOpinion || r.jdCitations?.matches?.length > 0) && (
        <details style={{ marginBottom: 14 }}>
          <summary>
            Evidence grounding &amp; second-opinion audit
            {r.secondOpinion ? ` · Gemma 4 ${r.secondOpinion.agrees ? "agrees" : "flagged review"} (${Math.round((r.secondOpinion.confidence || 0) * 100)}%)` : ""}
          </summary>
          {r.secondOpinion && (
            <p>
              <b>Gemma 4 audit (Q{r.secondOpinion.turn}):</b> {r.secondOpinion.note}
            </p>
          )}
          {r.jdCitations?.matches?.length > 0 && (
            <div>
              <small>Closest job-description clauses (embeddinggemma-2 · Q{r.jdCitations.turn})</small>
              {r.jdCitations.matches.map((m, idx) => (
                <p key={idx}>
                  <b>[{Math.round((m.similarity || 0) * 100)}% match]</b> {m.clause}
                </p>
              ))}
            </div>
          )}
        </details>
      )}
      <References r={r} />
      {r.skills.map(([label, value], i) => (
        <div key={i} className="measure">
          <div className="spread">
            <b>{label}</b>
            <span>{value == null ? "Not assessed" : value + "%"}</span>
          </div>
          <div>
            <i style={{ width: (value ?? 0) + "%" }} />
          </div>
          {r.counts && (
            <small>
              {r.rubric[i][1]}% weight · {r.counts[i]} scored
            </small>
          )}
        </div>
      ))}
      {r.anchors && (
        <details>
          <summary>How your score works</summary>
          <p>
            Only assessed skills count. Each rating from 1 to 5 maps to 0%, 25%,
            50%, 75% or 100%. We average ratings per skill, then apply the
            assessed weights.
          </p>
          {r.anchors.map((a, i) => (
            <p key={i}>
              {i + 1} · {a}
            </p>
          ))}
        </details>
      )}
    </div>
  );
}
export function Learning({ r, mode = "all" }) {
  if (!r.drills) return null;
  return (
    <div className="learning">
      {mode !== "days" && r.priorities?.some((v) => v.resources?.length) && (
        <section>
          <References r={r} />
        </section>
      )}
      {mode !== "days" && (
        <>
          <section>
            <small>01　/　EVIDENCE</small>
            <h2>Where your answer could be stronger</h2>
            {!r.gaps.length && (
              <p>
                No specific gaps established. Use the practice plan to gather
                more evidence.
              </p>
            )}
            {r.gaps.map((g) => (
              <article key={g.turn}>
                <b>
                  Q{g.turn} · {g.skill}
                </b>
                <p>{g.feedback}</p>
              </article>
            ))}
          </section>
          <section>
            <small>02　/　PRIORITIES</small>
            <h2>Skills to practise next</h2>
            {r.coachingLanguage && (
              <p>
                Coaching in {r.coachingLanguage} where available. Check the
                original English for technical terms.
              </p>
            )}
            {r.priorities.map((v, i) => (
              <article key={i}>
                <h3>
                  {i + 1}. {v.skill}
                  {v.turn ? " · Q" + v.turn : ""}
                </h3>
                <p>{v.why}</p>
                <p>{v.study}</p>
                {mode==="skills" && <StudyLink r={r} v={v}/>}
                {v.steps && (
                  <ol className="mastery">
                    {v.steps.map((step, j) => (
                      <li key={j}>{step}</li>
                    ))}
                  </ol>
                )}
                {v.translated && <p>{v.translated}</p>}
              </article>
            ))}
          </section>
        </>
      )}
      {mode !== "skills" && (
        <section>
          <small>03　/　7-DAY PLAN</small>
          <h2>Actionable Practice Drills &amp; Focus Areas</h2>
          {r.drills.map((task, i) => (
            <article className="drill" key={i}>
              <b>Day {i + 1}</b>
              <span>
                {task}
                {mode==="days" && <StudyLink r={r} day={i}/>}
                {r.translatedDrills?.[i] && <p>{r.translatedDrills[i]}</p>}
              </span>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
