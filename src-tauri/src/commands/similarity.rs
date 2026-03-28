use strsim::jaro_winkler;

use crate::models::{Candidate, ColumnMatch, MatchType, SimilarityResult};

const SIMILARITY_THRESHOLD: f64 = 0.4;

#[tauri::command]
pub fn compute_similarity(
    standard_headers: Vec<String>,
    user_headers: Vec<String>,
) -> SimilarityResult {
    let mut matches: Vec<ColumnMatch> = Vec::new();
    let mut matched_user_indices: Vec<usize> = Vec::new();

    for std_header in &standard_headers {
        let std_lower = std_header.trim().to_lowercase();
        let mut best_match: Option<(usize, f64)> = None;
        let mut candidates: Vec<Candidate> = Vec::new();

        for (idx, user_header) in user_headers.iter().enumerate() {
            let user_lower = user_header.trim().to_lowercase();

            if std_lower == user_lower {
                best_match = Some((idx, 1.0));
                candidates.clear();
                candidates.push(Candidate {
                    header: user_header.clone(),
                    similarity: 1.0,
                });
                break;
            }

            let sim = jaro_winkler(&std_lower, &user_lower);
            if sim >= SIMILARITY_THRESHOLD {
                candidates.push(Candidate {
                    header: user_header.clone(),
                    similarity: sim,
                });
            }

            if let Some((_, best_sim)) = best_match {
                if sim > best_sim {
                    best_match = Some((idx, sim));
                }
            } else if sim >= SIMILARITY_THRESHOLD {
                best_match = Some((idx, sim));
            }
        }

        candidates.sort_by(|a, b| b.similarity.partial_cmp(&a.similarity).unwrap());

        let (matched_header, similarity, match_type) = if let Some((idx, sim)) = best_match {
            if sim == 1.0 {
                matched_user_indices.push(idx);
                (Some(user_headers[idx].clone()), sim, MatchType::Exact)
            } else {
                (Some(candidates[0].header.clone()), sim, MatchType::Similar)
            }
        } else {
            (None, 0.0, MatchType::Unmatched)
        };

        matches.push(ColumnMatch {
            standard_header: std_header.clone(),
            matched_header,
            similarity,
            match_type,
            candidates,
        });
    }

    let extra_columns: Vec<String> = user_headers
        .iter()
        .enumerate()
        .filter(|(_idx, header)| {
            let header_lower = header.trim().to_lowercase();
            !standard_headers
                .iter()
                .any(|sh| sh.trim().to_lowercase() == header_lower)
        })
        .map(|(_, h)| h.clone())
        .collect();

    SimilarityResult {
        matches,
        extra_columns,
    }
}
