#include "nvdsinfer_custom_impl.h"
#include <algorithm>
#include <cmath>

extern "C"
bool NvDsInferParseYoloV8(
    std::vector<NvDsInferLayerInfo> const &outputLayersInfo,
    NvDsInferNetworkInfo const &networkInfo,
    NvDsInferParseDetectionParams const &detectionParams,
    std::vector<NvDsInferObjectDetectionInfo> &objectList)
{
    const NvDsInferLayerInfo &layer = outputLayersInfo[0];
    const float *data = (float *)layer.buffer;

    int num_classes = detectionParams.numClassesConfigured;
    int elements = layer.inferDims.d[1]; // 84
    int num_boxes = layer.inferDims.d[2];

    for (int i = 0; i < num_boxes; i++)
    {
        float obj_conf = data[i * elements + 4];
        if (obj_conf < detectionParams.perClassThreshold[0])
            continue;

        int class_id = -1;
        float max_prob = 0.0f;

        for (int c = 0; c < num_classes; c++)
        {
            float cls_conf = data[i * elements + 5 + c];
            if (cls_conf > max_prob)
            {
                max_prob = cls_conf;
                class_id = c;
            }
        }

        float conf = obj_conf * max_prob;
        if (conf < detectionParams.perClassThreshold[class_id])
            continue;

        float cx = data[i * elements + 0];
        float cy = data[i * elements + 1];
        float w  = data[i * elements + 2];
        float h  = data[i * elements + 3];

        NvDsInferObjectDetectionInfo obj;
        obj.classId = class_id;
        obj.detectionConfidence = conf;
        obj.left   = (cx - w / 2.0f) * networkInfo.width;
        obj.top    = (cy - h / 2.0f) * networkInfo.height;
        obj.width  = w * networkInfo.width;
        obj.height = h * networkInfo.height;

        objectList.push_back(obj);
    }

    return true;
}

