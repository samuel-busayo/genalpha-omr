use axum::Json;
use serde::Serialize;
use crate::{
    context::RequestContext,
    error::AppResult,
    middleware::tenant::ResolvedTenant,
};

#[derive(Serialize)]
pub struct TenantInfoResponse {
    pub is_school: bool,
    pub name: Option<String>,
    pub slug: Option<String>,
    pub logo_url: Option<String>,
    pub theme_primary: Option<String>,
    pub theme_secondary: Option<String>,
    pub address: Option<String>,
    pub contact_email: Option<String>,
    pub contact_phone: Option<String>,
}

pub async fn handle(
    ctx: RequestContext,
) -> AppResult<Json<TenantInfoResponse>> {
    match ctx.tenant {
        ResolvedTenant::School(info) => {
            Ok(Json(TenantInfoResponse {
                is_school: true,
                name: Some(info.name),
                slug: Some(info.slug),
                logo_url: info.logo_url,
                theme_primary: Some(info.theme_primary),
                theme_secondary: Some(info.theme_secondary),
                address: info.address,
                contact_email: Some(info.contact_email),
                contact_phone: info.contact_phone,
            }))
        }
        ResolvedTenant::SuperAdmin => {
            Ok(Json(TenantInfoResponse {
                is_school: false,
                name: None,
                slug: None,
                logo_url: None,
                theme_primary: None,
                theme_secondary: None,
                address: None,
                contact_email: None,
                contact_phone: None,
            }))
        }
    }
}
