//! The rules of the instance settings (SV-05.2 to SV-05.5): only the instance admin reads or
//! changes them, every new value passes its setting's check, and a change with any refused key or
//! value saves nothing.

use std::sync::Arc;

use axum::extract::FromRef;

use super::dto::{InstanceSettingsBody, InstanceSettingsChanges};
use super::repository::InstanceSettingsRepository;
use super::settings::{
    InstanceSettings, setting_definition, setting_values, unknown_setting_error,
};
use crate::error::AppError;
use crate::features::accounts::repository::{ADMIN_ROLE, User};
use crate::features::auth::clock::Clock;
use crate::state::AppState;

/// Reads and saves the instance settings, with the ports it needs.
#[derive(Clone)]
pub struct InstanceSettingsService {
    instance_settings: Arc<dyn InstanceSettingsRepository>,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for InstanceSettingsService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            instance_settings: state.instance_settings.clone(),
            clock: state.clock.clone(),
        }
    }
}

/// Answers 403 `forbidden` unless the user is the instance admin (SV-05.2).
pub fn require_admin(user: &User) -> Result<(), AppError> {
    if user.role == ADMIN_ROLE {
        return Ok(());
    }
    Err(AppError::Forbidden)
}

impl InstanceSettingsService {
    /// The instance settings as other features read them, such as sign-up reading
    /// `sign_up_open`.
    pub async fn read(&self) -> Result<InstanceSettings, AppError> {
        Ok(InstanceSettings::from_values(&self.settings_body().await?))
    }

    /// Every instance setting with its stored value or its default.
    pub async fn settings_body(&self) -> Result<InstanceSettingsBody, AppError> {
        let stored_rows = self.instance_settings.read_all().await?;
        Ok(setting_values(&stored_rows))
    }

    /// Every instance setting, for the instance admin only (SV-05.2).
    pub async fn read_for_admin(&self, user: &User) -> Result<InstanceSettingsBody, AppError> {
        require_admin(user)?;
        self.settings_body().await
    }

    /// Saves the changed settings for the instance admin and answers every setting after the
    /// save (SV-05.2 to SV-05.4). An unknown key or a value its setting refuses answers 422
    /// `invalid_fields` with every refused key at once and saves nothing.
    pub async fn save(
        &self,
        admin: &User,
        changes: InstanceSettingsChanges,
    ) -> Result<InstanceSettingsBody, AppError> {
        require_admin(admin)?;
        let mut field_errors = Vec::new();
        let mut values = Vec::with_capacity(changes.len());
        for (key, value) in &changes {
            let Some(definition) = setting_definition(key) else {
                field_errors.push(unknown_setting_error(key));
                continue;
            };
            match (definition.check)(value) {
                Ok(()) => values.push((definition.key.to_owned(), value.to_string())),
                Err(field_error) => field_errors.push(field_error),
            }
        }
        if !field_errors.is_empty() {
            return Err(AppError::InvalidFields(field_errors));
        }
        if !values.is_empty() {
            self.instance_settings
                .save(values, self.clock.now())
                .await?;
        }
        self.settings_body().await
    }
}
