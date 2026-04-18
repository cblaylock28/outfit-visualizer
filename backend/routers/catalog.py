from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse

from services import catalog as catalog_svc

router = APIRouter(prefix="/catalog")


@router.get("/status")
def catalog_status():
    return {"seeded": catalog_svc.is_seeded()}


@router.get("/filters")
def catalog_filters():
    return catalog_svc.get_filters()


@router.get("/items")
def list_items(
    master_category: str = Query(default=""),
    article_type:    str = Query(default=""),
    gender:          str = Query(default=""),
    base_colour:     str = Query(default=""),
    usage:           str = Query(default=""),
    search:          str = Query(default=""),
    limit:           int = Query(default=24, ge=1, le=100),
    offset:          int = Query(default=0, ge=0),
):
    items, total = catalog_svc.get_items(
        master_category=master_category,
        article_type=article_type,
        gender=gender,
        base_colour=base_colour,
        usage=usage,
        search=search,
        limit=limit,
        offset=offset,
    )
    return {"items": items, "total": total, "offset": offset, "limit": limit}


@router.get("/items/{product_id}/image")
def item_image(product_id: str):
    path = catalog_svc.get_image_path(product_id)
    if not path:
        raise HTTPException(status_code=404, detail="Image not found")
    return FileResponse(path, media_type="image/jpeg")
