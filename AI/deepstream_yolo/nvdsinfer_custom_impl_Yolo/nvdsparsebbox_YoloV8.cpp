/*
 * YOLOv8 Detection Parser for DeepStream
 * Output format: [1, 4+num_classes, num_boxes] = [1, 6, 8400] for 2 classes
 */

#include <algorithm>
#include <cmath>
#include <cstring>
#include <vector>
#include "nvdsinfer_custom_impl.h"

#define NUM_CLASSES 2
#define CONF_THRESHOLD 0.25f

extern "C" bool NvDsInferParseYoloV8(
    std::vector<NvDsInferLayerInfo> const &outputLayersInfo,
    NvDsInferNetworkInfo const &networkInfo,
    NvDsInferParseDetectionParams const &detectionParams,
    std::vector<NvDsInferObjectDetectionInfo> &objectList)
{
    const NvDsInferLayerInfo &output = outputLayersInfo[0];
    const float *data = (const float *)output.buffer;

    int dim0 = output.inferDims.d[0];
    int dim1 = output.inferDims.d[1];
    
    int num_channels, num_boxes;
    bool transposed;
    
    if (dim0 == 4 + NUM_CLASSES) {
        num_channels = dim0;
        num_boxes = dim1;
        transposed = true;
    } else if (dim1 == 4 + NUM_CLASSES) {
        num_boxes = dim0;
        num_channels = dim1;
        transposed = false;
    } else {
        num_channels = dim0;
        num_boxes = dim1;
        transposed = true;
    }

    float threshold = CONF_THRESHOLD;

    for (int i = 0; i < num_boxes; i++)
    {
        int class_id = -1;
        float max_conf = 0.0f;

        for (int c = 0; c < NUM_CLASSES; c++)
        {
            float cls_conf;
            if (transposed) {
                cls_conf = data[(4 + c) * num_boxes + i];
            } else {
                cls_conf = data[i * num_channels + 4 + c];
            }
            
            if (cls_conf > max_conf)
            {
                max_conf = cls_conf;
                class_id = c;
            }
        }

        if (max_conf < threshold || class_id < 0)
            continue;

        float cx, cy, w, h;
        if (transposed) {
            cx = data[0 * num_boxes + i];
            cy = data[1 * num_boxes + i];
            w  = data[2 * num_boxes + i];
            h  = data[3 * num_boxes + i];
        } else {
            cx = data[i * num_channels + 0];
            cy = data[i * num_channels + 1];
            w  = data[i * num_channels + 2];
            h  = data[i * num_channels + 3];
        }

        float left, top, width, height;
        
        if (cx <= 1.0f && cy <= 1.0f && w <= 1.0f && h <= 1.0f) {
            left = (cx - w / 2.0f) * networkInfo.width;
            top  = (cy - h / 2.0f) * networkInfo.height;
            width = w * networkInfo.width;
            height = h * networkInfo.height;
        } else {
            left = cx - w / 2.0f;
            top  = cy - h / 2.0f;
            width = w;
            height = h;
        }

        left = std::max(0.0f, left);
        top = std::max(0.0f, top);
        width = std::min(width, (float)networkInfo.width - left);
        height = std::min(height, (float)networkInfo.height - top);

        if (width <= 0 || height <= 0)
            continue;

        NvDsInferObjectDetectionInfo obj;
        obj.classId = class_id;
        obj.detectionConfidence = max_conf;
        obj.left = left;
        obj.top = top;
        obj.width = width;
        obj.height = height;

        objectList.push_back(obj);
    }

    return true;
}



